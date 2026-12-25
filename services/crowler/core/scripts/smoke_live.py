"""Live smoke test: actually hit the external sources and report what works.

Run from core/ with the venv active:
    python scripts/smoke_live.py

This is the ONLY script that touches the network. It makes read-only GETs to
public endpoints, respects the crawler's rate limiting, and prints a clear
pass/fail per source. Nothing is written anywhere except the local cache/DB.
"""
from __future__ import annotations

import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import session  # noqa: E402


def _last_weekday(d: date) -> date:
    while d.weekday() >= 5:  # Sat/Sun
        d -= timedelta(days=1)
    return d


def check(label: str, fn) -> bool:
    try:
        result = fn()
        print(f"  ✅ {label}: {result}")
        return True
    except Exception as exc:  # noqa: BLE001
        print(f"  ❌ {label}: {type(exc).__name__}: {exc}")
        return False


def main() -> int:
    print("Market Mentor — live smoke test\n")
    ok = 0
    total = 0

    with session() as conn:
        # 1) AMFI NAV (usually the most reachable)
        total += 1
        def amfi():
            from app.crawlers.amfi import run_nav_pull
            return f"{run_nav_pull(conn)} NAV rows stored"
        ok += check("AMFI NAVAll.txt", amfi)

        # 2) NSE bhavcopy (last weekday)
        total += 1
        def bhav():
            from app.crawlers.bhavcopy import run_eod_pull
            d = _last_weekday(date.today() - timedelta(days=1))
            return f"{run_eod_pull(conn, d)} price rows for {d.isoformat()}"
        ok += check("NSE UDiFF bhavcopy", bhav)

        # 3) News RSS
        total += 1
        def news():
            from app.crawlers.news import run_news_sweep
            return f"{run_news_sweep(conn)} new headlines"
        ok += check("News RSS feeds", news)

        # 4) BSE filings
        total += 1
        def filings():
            from app.crawlers.filings import run_filings_pull
            return f"{run_filings_pull(conn)} filings"
        ok += check("BSE announcements", filings)

    print(f"\n{ok}/{total} live sources reachable from this machine.")
    print("A failure here usually means the source blocks automated/datacenter "
          "traffic or changed its format — not a code bug (parsers are unit-tested).")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
