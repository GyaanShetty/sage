"""Corporate filings crawler (BSE corporate announcements JSON).

BSE exposes a public JSON announcements endpoint. We store headline, link, time
and kind — never full document text — and link each filing to a held/watched
symbol. Parsing is split from fetching for offline unit tests.

NOTE: BSE's endpoint, like NSE's, gates datacenter traffic and changes shape
occasionally; the fetch is best-effort and records health. The parser is the
stable, tested contract.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx

from app.config import settings
from app.crawlers.base import record_source
from app.db import utc_now
from app.entity_linking import build_universe, link_text

# Public announcements listing (BSE). Scrip-specific or all-market.
BSE_ANN_URL = (
    "https://api.bseindia.com/BseIndiaAPI/api/AnnGetData/w"
    "?strCat=-1&strPrevDate={d}&strToDate={d}&strSearch=P&strType=C&strscrip="
)
SOURCE = "bse_announcements"


def _classify(headline: str) -> str:
    h = headline.lower()
    if "result" in h or "financial" in h:
        return "results"
    if "shareholding" in h:
        return "shareholding"
    if any(k in h for k in ("dividend", "bonus", "split", "buyback")):
        return "corporate_action"
    return "announcement"


@dataclass
class Filing:
    symbol: str | None
    title: str
    url: str
    kind: str
    filed_at: str | None


def parse_bse_announcements(payload: str | dict) -> list[Filing]:
    """Parse BSE's AnnGetData JSON into filings. Tolerant of key casing."""
    data = json.loads(payload) if isinstance(payload, str) else payload
    # BSE sometimes double-encodes (a JSON string inside JSON).
    if isinstance(data, str):
        data = json.loads(data)
    if isinstance(data, list):
        table = data
    else:
        table = data.get("Table") or data.get("table") or []
    out: list[Filing] = []
    for row in table:
        title = (row.get("HEADLINE") or row.get("NEWSSUB") or "").strip()
        if not title:
            continue
        attach = row.get("ATTACHMENTNAME") or ""
        url = (f"https://www.bseindia.com/xml-data/corpfiling/AttachLive/{attach}"
               if attach else (row.get("NSURL") or "").strip())
        if not url:
            continue
        raw_dt = row.get("News_submission_dt") or row.get("DT_TM") or ""
        filed_at = None
        try:
            filed_at = datetime.fromisoformat(raw_dt).astimezone(timezone.utc).isoformat()
        except (ValueError, TypeError):
            pass
        out.append(Filing(
            symbol=(row.get("SCRIP_CD") and str(row.get("SLONGNAME") or "").strip()[:20]) or None,
            title=title, url=url, kind=_classify(title), filed_at=filed_at,
        ))
    return out


def store_filings(conn, filings: list[Filing], universe: dict) -> int:
    now = utc_now()
    stored = 0
    for f in filings:
        cur = conn.execute(
            """
            INSERT INTO filings (symbol, title, url, kind, filed_at, source, fetched_at)
            VALUES (?,?,?,?,?,?,?)
            ON CONFLICT(url) DO NOTHING
            """,
            (f.symbol, f.title, f.url, f.kind, f.filed_at, SOURCE, now),
        )
        if cur.rowcount:
            stored += 1
            row = conn.execute("SELECT id FROM filings WHERE url=?", (f.url,)).fetchone()
            for sym in link_text(f.title, universe):
                conn.execute(
                    "INSERT OR IGNORE INTO entity_links (item_type, item_id, symbol) "
                    "VALUES ('filing', ?, ?)", (row["id"], sym))
    return stored


def run_filings_pull(conn, d=None) -> int:
    from datetime import date as _date

    d = (d or _date.today()).strftime("%Y%m%d")
    syms = [r["symbol"] for r in conn.execute(
        "SELECT symbol FROM holdings UNION SELECT symbol FROM watchlist").fetchall()]
    universe = build_universe(syms) if syms else {}
    try:
        headers = {
            "User-Agent": settings.user_agent,
            "Accept": "application/json",
            "Referer": "https://www.bseindia.com/",
        }
        with httpx.Client(timeout=30.0, headers=headers) as c:
            resp = c.get(BSE_ANN_URL.format(d=d), follow_redirects=True)
            resp.raise_for_status()
            filings = parse_bse_announcements(resp.text)
        n = store_filings(conn, filings, universe)
        record_source(conn, SOURCE, status="ok")
        conn.commit()
        return n
    except Exception as exc:  # noqa: BLE001
        record_source(conn, SOURCE, status="error", error=str(exc))
        raise
