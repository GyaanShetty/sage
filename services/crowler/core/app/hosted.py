"""Running on a host that forgets, at an address anyone can reach.

On a machine of its own the crawler keeps everything in one SQLite file and
listens only to that machine, and nothing here does anything. On Vercel the
disk is emptied whenever the service goes quiet, two copies can be awake at
once, and the address is public. So there:

- the file is saved to a private Blob store after every change, and fetched
  back before it is needed;
- a copy that has fallen behind is refused when it tries to save, rather than
  undoing what the other one did;
- every request has to carry the token SAGE was given.
"""
from __future__ import annotations

import asyncio
import gzip
import os
import secrets
import sqlite3
import tempfile
import threading
import time
from pathlib import Path
from typing import Mapping, Protocol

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
# file. The prices change once a day, and each question counts towards the
# store's monthly allowance.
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
    def etag(self) -> str | None: ...
    def load(self) -> tuple[bytes, str]: ...
    def save(self, body: bytes, expecting: str | None) -> str: ...


def _bare(etag: str) -> str:
    return etag.removeprefix("W/").strip('"')


class BlobStore:
    """One file in a private Vercel Blob store.

    Vercel's own library does this too, but it is seventy megabytes and does
    not offer the conditional write.
    """

    API = "https://vercel.com/api/blob"
    PATH = "crowler/market-mentor.db.gz"

    def __init__(self, token: str, store_id: str, client: httpx.Client | None = None):
        self.token = token  # replaced on every request, since Vercel's expire
        self._id = store_id.strip().removeprefix("store_")
        self._http = client or httpx.Client(timeout=15.0)

    def _headers(self) -> dict[str, str]:
        return {
            "authorization": f"Bearer {self.token}",
            "x-api-version": "12",
            "x-vercel-blob-store-id": self._id,
        }

    def _send(self, method: str, url: str, **kw) -> httpx.Response:
        headers = self._headers() | kw.pop("headers", {})
        try:
            return self._http.request(method, url, headers=headers, **kw)
        except httpx.HTTPError as e:
            raise StoreError(f"the store did not answer: {type(e).__name__}") from e

    @property
    def _url(self) -> str:
        return f"https://{self._id.lower()}.private.blob.vercel-storage.com/{self.PATH}"

    def etag(self) -> str | None:
        r = self._send("GET", self.API, params={"url": self._url})
        if r.status_code == 404 and _code(r) in ("not_found", "blob_not_found"):
            return None
        if not r.is_success:
            raise StoreError(f"the store answered {r.status_code} {_code(r)}")
        return r.json()["etag"]

    def load(self) -> tuple[bytes, str]:
        # The download goes through a cache that can be a minute behind the
        # API, and saving on top of an old file would lose the newer one. So
        # it asks for the original, and checks that it is the current one.
        for _ in range(3):
            now = self.etag()
            r = self._send("GET", self._url, params={"cache": "0"})
            if not r.is_success:
                raise StoreError(f"the store answered {r.status_code}")
            if now and _bare(r.headers.get("etag", "")) == _bare(now):
                return r.content, now
            time.sleep(0.3)
        raise StoreError("the saved file kept changing")

    def save(self, body: bytes, expecting: str | None) -> str:
        headers = {
            "x-vercel-blob-access": "private",
            "x-add-random-suffix": "0",
            "x-content-type": "application/gzip",
            "x-cache-control-max-age": "60",
            "x-allow-overwrite": "1" if expecting else "0",
        }
        if expecting:
            headers["x-if-match"] = expecting
        r = self._send("PUT", self.API, params={"pathname": self.PATH}, headers=headers, content=body)
        if r.status_code == 412 or (expecting is None and r.status_code in (400, 409)):
            raise StoreConflict(f"another copy saved first ({r.status_code} {_code(r)})")
        if not r.is_success:
            raise StoreError(f"the store answered {r.status_code} {_code(r)}")
        return r.json()["etag"]


def _code(r: httpx.Response) -> str:
    try:
        return str(r.json()["error"]["code"])
    except (ValueError, KeyError, TypeError):
        return ""


class Keeper:
    """Keeps the local file and the saved one the same."""

    def __init__(self, store: Store):
        self.store = store
        self._etag: str | None = None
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
                now = self.store.etag()
                if now is not None and now != self._etag:
                    body, now = self.store.load()
                    _restore(body)
                self._etag = now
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
                self._etag = self.store.save(_snapshot(), self._etag)
                self._checked = time.monotonic()
            except StoreError:
                # What is on this disk now is not what is saved. Fetch it
                # again before answering anything else.
                self._etag, self._checked = "unsaved", None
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


def keeper(headers: Mapping[str, str]) -> Keeper | None:
    """The one for this process, or None on a machine that keeps its own disk."""
    global _keeper
    store_id = os.environ.get("BLOB_STORE_ID", "")
    fixed = os.environ.get("BLOB_READ_WRITE_TOKEN", "")
    # Vercel signs each request with a short-lived token for the project's own
    # storage; a store connected the older way has a fixed one instead.
    token = headers.get("x-vercel-oidc-token", "") if store_id else ""
    if not token and fixed:
        token, store_id = fixed, store_id or fixed.split("_")[3]
    if not (token and store_id):
        if os.environ.get("VERCEL"):
            raise StoreError("no store is connected")
        return None
    if _keeper is None:
        _keeper = Keeper(BlobStore(token, store_id))
    else:
        _keeper.store.token = token  # type: ignore[attr-defined]
    return _keeper


def _no(status: int, detail: str) -> JSONResponse:
    return JSONResponse({"detail": detail}, status_code=status)


async def gate(request: Request, call_next):
    """Around every request: is this allowed, and is the file here."""
    expected = os.environ.get("MM_API_TOKEN", "")
    if expected:
        given = request.headers.get("authorization", "").removeprefix("Bearer ")
        if not secrets.compare_digest(given.encode(), expected.encode()):
            return _no(401, "token required")
    elif os.environ.get("VERCEL"):
        # Forgetting to set it must not be the same as leaving the door open.
        return _no(503, "MM_API_TOKEN is not set")

    try:
        keep = keeper(request.headers)
        if keep is None:
            return await call_next(request)
        if request.method != "POST" or request.url.path not in WRITES:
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
