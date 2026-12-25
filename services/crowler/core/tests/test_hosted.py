"""Running on a host that empties the disk and gives everyone the address."""
import gzip
import json
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app import hosted
from app.crawlers import base
from app.db import session
from app.main import app


class FakeStore:
    """A Blob store with one file in it, and a count of what was asked."""

    def __init__(self):
        self.body, self.version, self.loads, self.down = None, 0, 0, False

    def etag(self):
        if self.down:
            raise hosted.StoreError("down")
        return f'"{self.version}"' if self.body is not None else None

    def load(self):
        self.loads += 1
        return self.body, self.etag()

    def save(self, body, expecting):
        if self.down:
            raise hosted.StoreError("down")
        if expecting != self.etag():
            raise hosted.StoreConflict("changed")
        self.body, self.version = body, self.version + 1
        return self.etag()


def add_price(symbol, day="2026-12-24", close=110.0):
    with session() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO prices (symbol, exchange, date, open, close, source, fetched_at) "
            "VALUES (?, 'NSE', ?, 100, ?, 't', 't')", (symbol, day, close))


def symbols():
    with session() as conn:
        return {r["symbol"] for r in conn.execute("SELECT DISTINCT symbol FROM prices")}


@pytest.fixture
def machine(tmp_path, monkeypatch):
    """Move the crawler onto a new, empty machine."""
    n = 0

    def move():
        nonlocal n
        n += 1
        monkeypatch.setattr(config, "DB_PATH", tmp_path / f"{n}.db")
    move()
    return move


# --- the file ---------------------------------------------------------------

def test_a_new_machine_picks_up_where_the_last_left_off(machine):
    store = FakeStore()
    first = hosted.Keeper(store)
    first.pull(force=True)
    add_price("INFY")
    first.push()

    machine()
    hosted.Keeper(store).pull()
    assert symbols() == {"INFY"}


def test_reads_do_not_ask_the_store_every_time(machine):
    store = FakeStore()
    k = hosted.Keeper(store)
    k.pull(force=True)
    add_price("INFY")
    k.push()
    machine()
    k = hosted.Keeper(store)
    for _ in range(5):
        k.pull()
    assert store.loads == 1


def test_a_write_starts_from_what_another_copy_saved(tmp_path, monkeypatch):
    store = FakeStore()
    a, b = hosted.Keeper(store), hosted.Keeper(store)
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "a.db")
    a.pull(force=True)
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "b.db")
    b.pull(force=True)
    add_price("TCS")
    b.push()

    monkeypatch.setattr(config, "DB_PATH", tmp_path / "a.db")
    a.pull(force=True)
    add_price("INFY")
    a.push()
    assert symbols() == {"TCS", "INFY"}


def test_a_copy_that_fell_behind_cannot_overwrite(tmp_path, monkeypatch):
    store = FakeStore()
    a, b = hosted.Keeper(store), hosted.Keeper(store)
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "b.db")
    b.pull(force=True)
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "a.db")
    a.pull(force=True)
    add_price("TCS")
    a.push()

    monkeypatch.setattr(config, "DB_PATH", tmp_path / "b.db")
    add_price("INFY")
    with pytest.raises(hosted.StoreError):
        b.push()
    # What it could not save it must not go on serving either.
    b.pull()
    assert symbols() == {"TCS"}


def test_an_outage_is_survived_only_by_a_copy_that_has_the_file(machine, monkeypatch):
    store = FakeStore()
    k = hosted.Keeper(store)
    k.pull(force=True)
    add_price("INFY")
    k.push()
    store.down = True
    monkeypatch.setattr(hosted, "STALE_S", 0)
    k.pull()
    assert symbols() == {"INFY"}
    with pytest.raises(hosted.StoreError):
        k.pull(force=True)
    machine()
    with pytest.raises(hosted.StoreError):
        hosted.Keeper(store).pull()


def test_the_saved_file_stays_small(machine):
    store = FakeStore()
    k = hosted.Keeper(store)
    k.pull(force=True)
    for d in range(1, 29):
        add_price("INFY", f"2026-11-{d:02d}")
    k.push()
    machine()
    hosted.Keeper(store).pull()
    with session() as conn:
        days = [r["date"] for r in conn.execute("SELECT date FROM prices ORDER BY date")]
    assert len(days) == hosted.KEEP_DAYS and days[-1] == "2026-11-28"


# --- the door ---------------------------------------------------------------

def test_at_home_nothing_changes(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("MM_API_TOKEN", raising=False)
    assert TestClient(app).get("/health").status_code == 200


def test_on_the_internet_the_token_is_required(monkeypatch):
    monkeypatch.setenv("MM_API_TOKEN", "right")
    c = TestClient(app)
    for path in ("/health", "/news", "/openapi.json", "/docs"):
        assert c.get(path).status_code == 401
        assert c.get(path, headers={"authorization": "Bearer wrong"}).status_code == 401
    assert c.get("/health", headers={"authorization": "Bearer right"}).status_code == 200


def test_hosted_without_a_token_it_answers_nobody(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("MM_API_TOKEN", raising=False)
    assert TestClient(app).get("/health").status_code == 503


# --- both, through the API --------------------------------------------------

def client(monkeypatch, store):
    monkeypatch.setattr(hosted, "keeper", lambda headers, _k=hosted.Keeper(store): _k)
    return TestClient(app)


def test_a_grade_is_remembered_on_the_next_machine(machine, monkeypatch):
    store = FakeStore()
    r = client(monkeypatch, store).post("/learn/grade", json={"slug": "pe-ratio", "grade": 5})
    assert r.status_code == 200
    slug = r.json()["slug"]
    machine()
    cards = client(monkeypatch, store).get("/learn/cards").json()
    assert next(c for c in cards if c["slug"] == slug)["status"] == "scheduled"


def test_a_write_that_could_not_be_saved_says_so(machine, monkeypatch):
    store = FakeStore()
    c = client(monkeypatch, store)
    real = store.save
    store.save = lambda *a: (_ for _ in ()).throw(hosted.StoreError("down"))
    assert c.post("/learn/grade", json={"slug": "pe-ratio", "grade": 5}).status_code == 503
    store.save = real


def test_reading_never_saves(machine, monkeypatch):
    store = FakeStore()
    c = client(monkeypatch, store)
    c.get("/learn/cards")
    c.post("/digest", json={"goal_text": "retire"})
    assert store.version == 0


def test_every_post_is_known_to_write_or_not():
    posts = {r.path for r in app.routes if "POST" in getattr(r, "methods", set())}
    assert posts == hosted.WRITES | hosted.ONLY_ASKS


# --- the store itself -------------------------------------------------------

def blob(handler):
    return hosted.BlobStore("tok", "store_AbC", httpx.Client(transport=httpx.MockTransport(handler)))


def test_blob_save_is_private_and_conditional():
    seen = {}

    def handler(req):
        seen.update(req.headers, url=str(req.url))
        return httpx.Response(200, json={"etag": '"2"'})
    assert blob(handler).save(b"x", '"1"') == '"2"'
    assert seen["x-vercel-blob-access"] == "private"
    assert seen["x-if-match"] == '"1"' and seen["x-allow-overwrite"] == "1"
    assert seen["authorization"] == "Bearer tok" and seen["x-vercel-blob-store-id"] == "AbC"


def test_blob_first_save_will_not_replace_anything():
    seen = {}

    def handler(req):
        seen.update(req.headers)
        return httpx.Response(200, json={"etag": '"1"'})
    blob(handler).save(b"x", None)
    assert seen["x-allow-overwrite"] == "0" and "x-if-match" not in seen


def test_blob_missing_is_none_but_an_error_is_an_error():
    gone = blob(lambda r: httpx.Response(404, json={"error": {"code": "not_found"}}))
    assert gone.etag() is None
    # "No such store" must not read as "nothing saved yet": that would start
    # again from empty.
    lost = blob(lambda r: httpx.Response(404, json={"error": {"code": "store_not_found"}}))
    for broken in (lost, blob(lambda r: httpx.Response(403, json={}))):
        with pytest.raises(hosted.StoreError):
            broken.etag()


def test_blob_load_reads_past_the_cache():
    def handler(req):
        if req.url.host == "abc.private.blob.vercel-storage.com":
            assert req.url.params["cache"] == "0"
            return httpx.Response(200, content=b"body", headers={"etag": 'W/"7"'})
        return httpx.Response(200, json={"etag": '"7"'})
    assert blob(handler).load() == (b"body", '"7"')


# --- feeds ------------------------------------------------------------------

def test_a_feed_is_fetched_again_once_it_is_old(tmp_path, monkeypatch):
    monkeypatch.setattr(base, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(base, "_throttle", lambda host: None)
    n = 0

    def handler(req):
        nonlocal n
        n += 1
        return httpx.Response(200, content=str(n).encode())
    c = httpx.Client(transport=httpx.MockTransport(handler))
    get = lambda age: base.cached_get(c, "https://x.test/rss", cache_key="k", max_age_s=age)
    assert get(600) == b"1" and get(600) == b"1"
    assert get(0) == b"2"
    # A day's closing prices never change, so they are still kept for good.
    assert get(None) == b"2"
