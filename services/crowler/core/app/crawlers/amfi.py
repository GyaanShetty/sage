"""AMFI daily NAV crawler.

AMFI publishes all-scheme NAVs as a semicolon-delimited text file (NAVAll.txt),
refreshed each evening IST. This is an authoritative, free, public source.
Parsing is split from fetching so it is unit-testable offline.

The file groups rows under AMC / scheme-type headers; data rows have the shape:
  Scheme Code;ISIN Div Payout/ISIN Growth;ISIN Div Reinvestment;Scheme Name;NAV;Date
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime

import httpx

from app.config import settings
from app.crawlers.base import cached_get, record_source
from app.db import utc_now

NAVALL_URL = "https://portal.amfiindia.com/spages/NAVAll.txt"
SOURCE = "amfi_navall"


@dataclass
class NavRow:
    scheme_code: str
    isin: str | None
    scheme_name: str
    nav: float
    date: date


def _parse_date(raw: str) -> date | None:
    raw = raw.strip()
    for fmt in ("%d-%b-%Y", "%d-%B-%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def parse_navall(text: str) -> list[NavRow]:
    rows: list[NavRow] = []
    for line in text.splitlines():
        line = line.strip()
        if not line or ";" not in line:
            continue  # header / blank / AMC name line
        parts = [p.strip() for p in line.split(";")]
        if len(parts) < 6 or parts[0].lower() == "scheme code":
            continue
        code = parts[0]
        if not code.isdigit():
            continue
        # NAV and Date are always the last two columns; the middle columns grew
        # from 6- to 8-field layouts (added Plan/Option), so index from the end.
        try:
            nav = float(parts[-2])
        except ValueError:
            continue  # e.g. "N.A."
        d = _parse_date(parts[-1])
        if d is None:
            continue
        isin = (parts[1] if parts[1] not in ("", "-") else
                (parts[2] if parts[2] not in ("", "-") else None))
        rows.append(NavRow(code, isin, parts[3], nav, d))
    return rows


def store_nav(conn, rows: list[NavRow]) -> int:
    now = utc_now()
    n = 0
    for r in rows:
        conn.execute(
            """
            INSERT INTO nav (scheme_code, isin, nav, date, source, fetched_at)
            VALUES (?,?,?,?,?,?)
            ON CONFLICT(scheme_code, date) DO UPDATE SET
                isin=excluded.isin, nav=excluded.nav,
                source=excluded.source, fetched_at=excluded.fetched_at
            """,
            (r.scheme_code, r.isin, r.nav, r.date.isoformat(), SOURCE, now),
        )
        n += 1
    return n


def run_nav_pull(conn) -> int:
    """Idempotent daily NAV pull with source-health tracking."""
    try:
        with httpx.Client(timeout=60.0, headers={"User-Agent": settings.user_agent}) as c:
            raw = cached_get(c, NAVALL_URL, cache_key=f"navall_{date.today().isoformat()}.txt")
        rows = parse_navall(raw.decode("utf-8", errors="replace"))
        count = store_nav(conn, rows)
        record_source(conn, SOURCE, status="ok")
        conn.commit()
        return count
    except Exception as exc:  # noqa: BLE001
        record_source(conn, SOURCE, status="error", error=str(exc))
        raise
