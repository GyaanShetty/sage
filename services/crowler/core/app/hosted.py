"""Running on a host that forgets, at an address anyone can reach.

On a machine of its own the crawler keeps everything in one SQLite file and
listens only to that machine, and nothing here does anything. Inside SAGE's
own Vercel project (see api/nse.py) the disk is emptied whenever the service
goes quiet, two copies can be awake at once, and the address is public. So
there:

- the file is saved to a private Supabase bucket after every change, and
  fetched back before it is needed;
- a copy that has fallen behind is refused when it tries to save, rather than
  undoing what the other one did;
- every request has to carry a token only SAGE can make.
"""
from __future__ import annotations

import asyncio
import gzip
import hmac
import os
import sqlite3
import tempfile
import threading
import time
from pathlib import Path
from typing import Protocol

import httpx
from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.db import connect, init_db

# Which POSTs change the file. The rest only ask a question that is too long
# for a URL. A test holds these two lists against the routes that exist.
WRITES = {
    "/sync", "/market/refresh", "/alerts/evaluate", "/learn/grade", "/journal",
    "/fundamentals/import",
}
ONLY_ASKS = {"/digest", "/plan", "/explain/plan", "/scenario"}

# How long a copy may go on answering before it asks whether there is a newer
# file. The prices change once a day.
STALE_S = 300

# Trading days of prices, and days of news, that go into the saved file. Every
# answer is about the latest day; all the history would be fetched on waking.
KEEP_DAYS = 10
KEEP_NEWS_DAYS = 90


class StoreError(Exception):
    """The saved file could not be read or written."""


class StoreConflict(StoreError):
    """Somebody else saved first."""


class Store(Protocol):
    def latest(self) -> str | None: ...
    def load(self, version: str) -> bytes: ...
    def save(self, body: bytes, after: str | None) -> str: ...


class SupabaseStore:
    """Numbered copies of one file, in a bucket only the service key opens.

    Supabase has no "replace this only if nobody else has", but it does have
    "create this only if it does not exist". So each save is a new file with
    the next number, and of two copies saving at once, one is told no. It also
    means a name never changes its contents, so no cache can serve an old one.
    """

    BUCKET = "crowler"
    SPARE = 2  # older copies left behind the newest

    def __init__(self, url: str, key: str, client: httpx.Client | None = None):
        self._base = f"{url.strip().rstrip('/')}/storage/v1"
        self._key = key.strip()
        self._http = client or httpx.Client(timeout=15.0)

    @staticmethod
    def _name(n: int) -> str:
        return f"{n:08d}.db.gz"  # padded, so that sorting by name is by number

    def _send(self, method: str, path: str, **kw) -> httpx.Response:
        headers = {"authorization": f"Bearer {self._key}", "apikey": self._key} | kw.pop("headers", {})
        try:
            return self._http.request(method, f"{self._base}{path}", headers=headers, **kw)
        except httpx.HTTPError as e:
            raise StoreError(f"the store did not answer: {type(e).__name__}") from e

    def latest(self) -> str | None:
        r = self._send("POST", f"/object/list/{self.BUCKET}", json={
            "prefix": "", "limit": 1, "sortBy": {"column": "name", "order": "desc"}})
        if _status(r) == 404:
            return None  # the bucket is made by the first save
        if not r.is_success:
            raise StoreError(f"listing answered {_status(r)}")
        names = [f["name"] for f in r.json() if f.get("name", "").endswith(".db.gz")]
        return names[0].split(".")[0] if names else None

    def load(self, version: str) -> bytes:
        r = self._send("GET", f"/object/authenticated/{self.BUCKET}/{self._name(int(version))}")
        if not r.is_success:
            raise StoreError(f"fetching {version} answered {_status(r)}")
        return r.content

    def save(self, body: bytes, after: str | None) -> str:
        n = int(after or 0) + 1

        def put() -> httpx.Response:
            return self._send("POST", f"/object/{self.BUCKET}/{self._name(n)}", content=body,
                              headers={"content-type": "application/gzip", "x-upsert": "false"})
        r = put()
        if _status(r) == 404:
            made = self._send("POST", "/bucket", json={"id": self.BUCKET, "name": self.BUCKET, "public": False})
            if not made.is_success and _status(made) != 409:
                raise StoreError(f"making the bucket answered {_status(made)}")
            r = put()
        if _status(r) == 409:
            raise StoreConflict("another copy saved first")
        if not r.is_success:
            raise StoreError(f"saving answered {_status(r)}")
        if n > self.SPARE + 1:
            try:
                self._send("DELETE", f"/object/{self.BUCKET}", json={"prefixes": [self._name(n - self.SPARE - 1)]})
            except StoreError as e:
                print(f"store: an old copy was left behind: {e}")
        return self._name(n).split(".")[0]


def _status(r: httpx.Response) -> int:
    """Supabase Storage answers 400 for most things and puts the real status
    in the body."""
    if r.is_success:
        return r.status_code
    try:
        return int(r.json()["statusCode"])
    except (ValueError, KeyError, TypeError):
        return r.status_code


class Keeper:
    """Keeps the local file and the saved one the same."""

    def __init__(self, store: Store):
        self.store = store
        self._have: str | None = None
        self._checked: float | None = None
        self._files = threading.Lock()
        self.writing = asyncio.Lock()

    def pull(self, force: bool = False) -> None:
        # SAGE opens a page with four questions at once. The lock makes that
        # one download, with three waiting for it.
        with self._files:
            if not force and self._checked is not None and time.monotonic() - self._checked < STALE_S:
                return
            try:
                newest = self.store.latest()
                if newest is not None and newest != self._have:
                    _restore(self.store.load(newest))
                self._have = newest
            except StoreError:
                # Yesterday's prices are better than none. But a copy that has
                # never had the file would answer "nothing", which is wrong,
                # and a write on top of an old one would lose something.
                if force or self._checked is None:
                    raise
            self._checked = time.monotonic()

    def push(self) -> None:
        with self._files:
            try:
                self._have = self.store.save(_snapshot(), self._have)
                self._checked = time.monotonic()
            except StoreError:
                # What is on this disk now is not what is saved. Fetch it
                # again before answering anything else.
                self._have, self._checked = "unsaved", None
                raise


def _snapshot() -> bytes:
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "out.db"
        live, copy = connect(), sqlite3.connect(path)
        try:
            live.backup(copy)
            copy.execute(
                "DELETE FROM prices WHERE date NOT IN "
                "(SELECT DISTINCT date FROM prices ORDER BY date DESC LIMIT ?)", (KEEP_DAYS,))
            copy.execute("DELETE FROM news WHERE fetched_at < datetime('now', ?)", (f"-{KEEP_NEWS_DAYS} days",))
            copy.execute("DELETE FROM entity_links WHERE item_type = 'news' AND item_id NOT IN (SELECT id FROM news)")
            copy.commit()
            copy.execute("PRAGMA journal_mode=DELETE")
            copy.execute("VACUUM")
        finally:
            live.close()
            copy.close()
        return gzip.compress(path.read_bytes(), mtime=0)


def _restore(body: bytes) -> None:
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "in.db"
        path.write_bytes(gzip.decompress(body))
        saved, live = sqlite3.connect(path), connect()
        try:
            # Copied in as one transaction, not swapped underneath: another
            # request may be halfway through reading the file.
            saved.backup(live)
            init_db(live)  # a newer version may have added a table since
        finally:
            saved.close()
            live.close()


_keeper: Keeper | None = None


def keeper() -> Keeper | None:
    """The one for this process, or None on a machine that keeps its own disk."""
    global _keeper
    if not os.environ.get("VERCEL"):
        return None
    if _keeper is None:
        url, key = os.environ.get("NEXT_PUBLIC_SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        if not (url and key):
            raise StoreError("Supabase is not configured")
        _keeper = Keeper(SupabaseStore(url, key))
    return _keeper


def token() -> str:
    """What SAGE has to send; empty when nobody has to send anything.

    Inside SAGE's own project both ends already hold CRON_SECRET, so each works
    this out from it and there is no second secret to set. core/crowler/client.ts
    does the same sum.
    """
    if os.environ.get("MM_API_TOKEN"):
        return os.environ["MM_API_TOKEN"]
    secret = os.environ.get("CRON_SECRET", "") if os.environ.get("VERCEL") else ""
    return hmac.new(secret.encode(), b"crowler", "sha256").hexdigest() if secret else ""


def _no(status: int, detail: str) -> JSONResponse:
    return JSONResponse({"detail": detail}, status_code=status)


async def gate(request: Request, call_next):
    """Around every request: is this allowed, and is the file here."""
    expected = token()
    if expected:
        given = request.headers.get("authorization", "").removeprefix("Bearer ")
        if not hmac.compare_digest(given.encode(), expected.encode()):
            return _no(401, "token required")
    elif os.environ.get("VERCEL"):
        # Forgetting to set it must not be the same as leaving the door open.
        return _no(503, "no token is set")

    try:
        keep = keeper()
        if keep is None:
            return await call_next(request)
        # Inside SAGE the crawler sits under /api/nse; the lists do not say so.
        path = request.url.path.removeprefix(request.scope.get("root_path", ""))
        if request.method != "POST" or path not in WRITES:
            await run_in_threadpool(keep.pull)
            return await call_next(request)
        async with keep.writing:
            await run_in_threadpool(keep.pull, True)
            response = await call_next(request)
            if response.status_code < 400:
                await run_in_threadpool(keep.push)
            return response
    except StoreError as e:
        print(f"store: {e}")
        return _no(503, "the saved data could not be reached")
