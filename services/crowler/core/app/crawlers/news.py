"""News + filings via RSS. Stores headline, link, time and a short summary.

We never store full article text — only the headline and the feed's own short
description (a snippet), truncated. True summaries "in our own words" are
generated later by the grounded LLM layer (M4); until then this snippet is
clearly attributed to its source feed.

Parsing is split from fetching so it is unit-testable offline.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import httpx
# defusedxml hardens against XXE / billion-laughs in untrusted feeds.
from defusedxml.ElementTree import fromstring as _xml_fromstring

from app.config import settings
from app.crawlers.base import cached_get, record_source
from app.db import utc_now
from app.entity_linking import build_universe, link_text

# Reputable India markets feeds (RSS). Confirm each outlet's terms for personal
# use; all expose public RSS. Full text is never stored.
NEWS_FEEDS: dict[str, str] = {
    "Economic Times Markets": "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
    "Livemint Markets": "https://www.livemint.com/rss/markets",
    "Business Standard Markets": "https://www.business-standard.com/rss/markets-106.rss",
}

SUMMARY_MAX = 300
FEED_MAX_AGE_S = 600


@dataclass
class FeedItem:
    title: str
    url: str
    published_at: str | None
    summary: str | None


def _clean(text: str | None) -> str | None:
    if not text:
        return None
    # strip tags and whitespace; truncate (snippet only, never full text)
    import re

    t = re.sub(r"<[^>]+>", " ", text)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > SUMMARY_MAX:
        t = t[:SUMMARY_MAX].rstrip() + "…"
    return t or None


def _parse_date(raw: str | None) -> str | None:
    if not raw:
        return None
    try:
        return parsedate_to_datetime(raw).astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError):
        try:
            return datetime.fromisoformat(raw).astimezone(timezone.utc).isoformat()
        except ValueError:
            return None


def parse_rss(xml_text: str) -> list[FeedItem]:
    """Parse an RSS 2.0 feed into items (title, link, pubDate, description)."""
    items: list[FeedItem] = []
    root = _xml_fromstring(xml_text)
    for item in root.iter("item"):
        title = (item.findtext("title") or "").strip()
        url = (item.findtext("link") or "").strip()
        if not title or not url:
            continue
        items.append(
            FeedItem(
                title=title,
                url=url,
                published_at=_parse_date(item.findtext("pubDate")),
                summary=_clean(item.findtext("description")),
            )
        )
    return items


def fetch_feed(client: httpx.Client, name: str, url: str) -> list[FeedItem]:
    raw = cached_get(
        client, url,
        cache_key=f"rss_{name.replace(' ', '_')}.xml",
        headers={"User-Agent": settings.user_agent},
        max_age_s=FEED_MAX_AGE_S,
    )
    return parse_rss(raw.decode("utf-8", errors="replace"))


def store_news(conn, source: str, items: list[FeedItem], universe: dict) -> int:
    now = utc_now()
    stored = 0
    for it in items:
        cur = conn.execute(
            """
            INSERT INTO news (title, url, published_at, summary, source, fetched_at)
            VALUES (?,?,?,?,?,?)
            ON CONFLICT(url) DO NOTHING
            """,
            (it.title, it.url, it.published_at, it.summary, source, now),
        )
        if cur.rowcount:
            stored += 1
            row = conn.execute("SELECT id FROM news WHERE url=?", (it.url,)).fetchone()
            for sym in link_text(f"{it.title} {it.summary or ''}", universe):
                conn.execute(
                    "INSERT OR IGNORE INTO entity_links (item_type, item_id, symbol) "
                    "VALUES ('news', ?, ?)",
                    (row["id"], sym),
                )
    return stored


def run_news_sweep(conn) -> int:
    """Pre-market news sweep across all feeds. Idempotent (URL-deduped)."""
    syms = [r["symbol"] for r in conn.execute(
        "SELECT symbol FROM holdings UNION SELECT symbol FROM watchlist").fetchall()]
    universe = build_universe(syms) if syms else None
    total = 0
    with httpx.Client(timeout=20.0) as client:
        for name, url in NEWS_FEEDS.items():
            try:
                items = fetch_feed(client, name, url)
                total += store_news(conn, name, items, universe or {})
                record_source(conn, f"news:{name}", status="ok")
            except Exception as exc:  # noqa: BLE001
                record_source(conn, f"news:{name}", status="error", error=str(exc))
    conn.commit()
    return total
