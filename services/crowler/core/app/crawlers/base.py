"""Shared crawler helpers: polite rate limiting, caching, source health."""
from __future__ import annotations

import time
from pathlib import Path

import httpx

from app.config import CACHE_DIR, settings
from app.db import utc_now

_last_request: dict[str, float] = {}


def _throttle(host: str) -> None:
    """<= 1 req/s per host (configurable)."""
    now = time.monotonic()
    last = _last_request.get(host, 0.0)
    wait = settings.crawl_min_interval_s - (now - last)
    if wait > 0:
        time.sleep(wait)
    _last_request[host] = time.monotonic()


def cached_get(
    client: httpx.Client, url: str, *, cache_key: str, headers: dict | None = None,
    max_age_s: float | None = None,
) -> bytes:
    """GET with aggressive on-disk caching. Cache hits skip the network.

    Kept for good unless `max_age_s` is given: right for a past day's prices,
    wrong for a feed, which is a different document an hour later.
    """
    cache_file = CACHE_DIR / cache_key
    if cache_file.exists() and (
        max_age_s is None or time.time() - cache_file.stat().st_mtime < max_age_s
    ):
        return cache_file.read_bytes()

    host = httpx.URL(url).host or "unknown"
    _throttle(host)
    resp = client.get(url, headers=headers, follow_redirects=True)
    resp.raise_for_status()
    cache_file.write_bytes(resp.content)
    return resp.content


def record_source(conn, name: str, *, status: str, error: str | None = None) -> None:
    now = utc_now()
    success = now if status == "ok" else None
    conn.execute(
        """
        INSERT INTO sources (name, last_run, last_success, status, error)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
            last_run=excluded.last_run,
            last_success=COALESCE(excluded.last_success, sources.last_success),
            status=excluded.status,
            error=excluded.error
        """,
        (name, now, success, status, error),
    )
