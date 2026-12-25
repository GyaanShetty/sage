"""NSE EOD price crawler via the free UDiFF bhavcopy (CSV inside a ZIP).

NSE is retiring the legacy .MS/.MD formats through late 2026 in favour of the
UDiFF format, so we target that. NSE blocks naive clients, so we prime cookies
by hitting the homepage first, send a real User-Agent, rate-limit and cache.

Parsing is split from fetching so it is unit-testable without the network.
"""
from __future__ import annotations

import csv
import io
import zipfile
from datetime import date
from typing import Iterable

import httpx

from app.config import settings
from app.crawlers.base import cached_get, record_source
from app.db import utc_now
from app.models import PriceBar

NSE_HOME = "https://www.nseindia.com"
# UDiFF Common Bhavcopy Final (zipped CSV), dated YYYYMMDD.
UDIFF_URL = (
    "https://nsearchives.nseindia.com/content/cm/"
    "BhavCopy_NSE_CM_0_0_0_{yyyymmdd}_F_0000.csv.zip"
)

SOURCE = "nse_bhavcopy_udiff"


def _headers() -> dict[str, str]:
    return {
        "User-Agent": settings.user_agent,
        "Accept": "text/csv,application/zip,*/*",
        "Accept-Language": "en-US,en;q=0.9",
    }


def parse_udiff_csv(text: str, *, exchange: str = "NSE") -> list[PriceBar]:
    """Parse a UDiFF bhavcopy CSV into EQ-series price bars.

    UDiFF columns include: TradDt, TckrSymb, SctySrs, OpnPric, HghPric, LwPric,
    ClsPric, TtlTradgVol. We keep only the equity series (EQ/BE).
    """
    bars: list[PriceBar] = []
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        series = (row.get("SctySrs") or row.get("SERIES") or "").strip()
        if series and series not in {"EQ", "BE"}:
            continue
        symbol = (row.get("TckrSymb") or row.get("SYMBOL") or "").strip()
        close = row.get("ClsPric") or row.get("CLOSE")
        if not symbol or not close:
            continue
        trad = (row.get("TradDt") or row.get("DATE1") or "").strip()
        try:
            bar_date = date.fromisoformat(trad[:10])
        except ValueError:
            continue

        def _f(*keys: str) -> float | None:
            for k in keys:
                v = row.get(k)
                if v not in (None, "", "-"):
                    try:
                        return float(v)
                    except ValueError:
                        return None
            return None

        bars.append(
            PriceBar(
                symbol=symbol,
                exchange=exchange,
                date=bar_date,
                open=_f("OpnPric", "OPEN"),
                high=_f("HghPric", "HIGH"),
                low=_f("LwPric", "LOW"),
                close=float(close),
                volume=_f("TtlTradgVol", "TOTTRDQTY"),
                source=SOURCE,
            )
        )
    return bars


def fetch_bhavcopy(d: date) -> list[PriceBar]:
    """Fetch and parse one day's bhavcopy. Cached by date (idempotent)."""
    yyyymmdd = d.strftime("%Y%m%d")
    url = UDIFF_URL.format(yyyymmdd=yyyymmdd)
    with httpx.Client(timeout=30.0, headers=_headers()) as client:
        # Prime cookies; NSE rejects cold requests.
        try:
            client.get(NSE_HOME, follow_redirects=True)
        except httpx.HTTPError:
            pass
        raw = cached_get(client, url, cache_key=f"bhavcopy_{yyyymmdd}.zip")
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        name = zf.namelist()[0]
        text = zf.read(name).decode("utf-8", errors="replace")
    return parse_udiff_csv(text)


def store_prices(conn, bars: Iterable[PriceBar]) -> int:
    now = utc_now()
    n = 0
    for b in bars:
        conn.execute(
            """
            INSERT INTO prices
                (symbol, exchange, date, open, high, low, close, volume, source, fetched_at)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(symbol, exchange, date) DO UPDATE SET
                open=excluded.open, high=excluded.high, low=excluded.low,
                close=excluded.close, volume=excluded.volume,
                source=excluded.source, fetched_at=excluded.fetched_at
            """,
            (b.symbol, b.exchange, b.date.isoformat(), b.open, b.high, b.low,
             b.close, b.volume, b.source, now),
        )
        n += 1
    return n


def run_eod_pull(conn, d: date) -> int:
    """Idempotent EOD job for one trading day, with source-health tracking."""
    try:
        bars = fetch_bhavcopy(d)
        count = store_prices(conn, bars)
        record_source(conn, SOURCE, status="ok")
        return count
    except Exception as exc:  # noqa: BLE001 - surface to sources table
        record_source(conn, SOURCE, status="error", error=str(exc))
        raise
