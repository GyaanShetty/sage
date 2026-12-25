"""Running on a host that empties the disk and gives everyone the address."""
import importlib.util
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app import hosted
from app.crawlers import base
from app.db import session
from app.main import app


class FakeStore:
    """A store with one file in it, and a count of what was asked."""

    def __init__(self):
        self.body, self.version, self.loads, self.down = None, 0, 0, False

    def latest(self):
        if self.down:
            raise hosted.StoreError("down")
        return str(self.version) if self.body is not None else None

    def load(self, version):
        self.loads += 1
        return self.body

    def save(self, body, after):
        if self.down:
            raise hosted.StoreError("down")
        if after != self.latest():
            raise hosted.StoreConflict("changed")
        self.body, self.version = body, self.version + 1
        return self.latest()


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
    for name in ("MM_API_TOKEN", "CRON_SECRET"):
        monkeypatch.delenv(name, raising=False)
    assert TestClient(app).get("/health").status_code == 503


def test_both_ends_work_out_the_same_token(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("MM_API_TOKEN", raising=False)
    monkeypatch.setenv("CRON_SECRET", "example")
    # tests/crowler.test.ts holds SAGE to this same value.
    assert hosted.token() == "9e3a65eefa11cdc9d2eec52dfe5d50cd87623b70e0dc13d242c89e9ae428eb85"
    # At home the clock's secret means nothing to the crawler.
    monkeypatch.delenv("VERCEL")
    assert hosted.token() == ""


# --- both, through the API --------------------------------------------------

def client(monkeypatch, store):
    monkeypatch.setattr(hosted, "keeper", lambda _k=hosted.Keeper(store): _k)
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

class FakeSupabase:
    """Enough of Supabase Storage to refuse what the real one refuses."""

    def __init__(self):
        self.files, self.bucket = {}, None

    def __call__(self, req):
        assert req.headers["authorization"] == "Bearer key"
        path, method = req.url.path.removeprefix("/storage/v1"), req.method
        no = lambda code, what: httpx.Response(400, json={"statusCode": str(code), "error": what})
        if path == "/bucket":
            self.bucket = json.loads(req.content)
            return httpx.Response(200, json={})
        if path == "/object/list/crowler":
            newest = sorted(self.files, reverse=True)[:json.loads(req.content)["limit"]]
            return httpx.Response(200, json=[{"name": n} for n in newest])
        if self.bucket is None:
            return no(404, "Bucket not found")
        if method == "DELETE":
            for n in json.loads(req.content)["prefixes"]:
                self.files.pop(n, None)
            return httpx.Response(200, json=[])
        name = path.rsplit("/", 1)[1]
        if method == "POST":
            assert req.headers["x-upsert"] == "false"
            if name in self.files:
                return no(409, "Duplicate")
            self.files[name] = req.content
            return httpx.Response(200, json={"Key": name})
        return httpx.Response(200, content=self.files[name]) if name in self.files else no(404, "not_found")


def supabase(handler):
    return hosted.SupabaseStore("https://x.supabase.co/", "key", httpx.Client(transport=httpx.MockTransport(handler)))


def test_the_first_save_makes_a_private_bucket():
    fake = FakeSupabase()
    s = supabase(fake)
    assert s.latest() is None
    v = s.save(b"one", None)
    assert fake.bucket["public"] is False
    assert s.latest() == v and s.load(v) == b"one"


def test_two_saves_at_once_and_one_is_told_no():
    s = supabase(FakeSupabase())
    first = s.save(b"one", None)
    s.save(b"theirs", first)
    with pytest.raises(hosted.StoreConflict):
        s.save(b"ours", first)
    assert s.load(s.latest()) == b"theirs"


def test_old_copies_are_cleared_away_and_ten_sorts_after_nine():
    fake = FakeSupabase()
    s, v = supabase(fake), None
    for n in range(1, 13):
        v = s.save(str(n).encode(), v)
    assert s.load(s.latest()) == b"12"
    assert len(fake.files) == hosted.SupabaseStore.SPARE + 1


def test_trouble_is_never_taken_for_nothing_saved_yet():
    for status in (401, 403, 500):
        with pytest.raises(hosted.StoreError):
            supabase(lambda r, s=status: httpx.Response(s, json={})).latest()

    def unreachable(req):
        raise httpx.ConnectError("no route")
    with pytest.raises(hosted.StoreError):
        supabase(unreachable).latest()


# --- inside SAGE ------------------------------------------------------------

REPO = Path(__file__).resolve().parents[4]


def test_the_function_installs_the_same_versions():
    pins = lambda p: dict(l.split("==") for l in p.read_text().split() if "==" in l)
    here, there = pins(REPO / "services/crowler/core/requirements.txt"), pins(REPO / "api/requirements.txt")
    assert there and all(here.get(k) == v for k, v in there.items())


def function():
    spec = importlib.util.spec_from_file_location("nse", REPO / "api/nse.py")
    nse = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(nse)
    return TestClient(nse.app)


def test_a_write_through_the_function_is_saved(machine, monkeypatch):
    store = FakeStore()
    client(monkeypatch, store)
    r = function().post("/api/nse/learn/grade", json={"slug": "pe-ratio", "grade": 5})
    assert r.status_code == 200 and store.version == 1


def test_the_function_answers_under_its_own_path(monkeypatch):
    monkeypatch.setenv("MM_API_TOKEN", "right")
    c = function()
    ok = {"authorization": "Bearer right"}
    assert c.get("/api/nse/health", headers=ok).json()["status"] == "ok"
    assert c.get("/api/nse/market/pulse").status_code == 401
    assert c.get("/health", headers=ok).status_code == 404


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
