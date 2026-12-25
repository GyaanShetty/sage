"""Central configuration and feature flags.

Everything stays local by default. Only the LLM layer (later milestones) ever
leaves the machine. Secrets are NEVER read from here in plaintext at rest; the
Kite access token lives in the OS keychain (see brokers/kite.py).
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

# Project-local data dir (kept out of the source tree, local-first).
# On Vercel /tmp is the only place that can be written to; app/hosted.py saves
# what matters from there.
_HOME = Path("/tmp") if os.environ.get("VERCEL") else Path.home()
DATA_DIR = Path(os.environ.get("MM_DATA_DIR", _HOME / ".market-mentor"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.environ.get("MM_DB_PATH", DATA_DIR / "market-mentor.db"))
CACHE_DIR = Path(os.environ.get("MM_CACHE_DIR", DATA_DIR / "cache"))
CACHE_DIR.mkdir(parents=True, exist_ok=True)


def _flag(name: str, default: bool) -> bool:
    val = os.environ.get(name)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    # Which broker provider to use: "sample" (bundled demo data) or "kite".
    broker_provider: str = os.environ.get("MM_BROKER", "sample")

    # M1 price source is the free NSE bhavcopy. The paid Kite history tier
    # (~Rs 500/mo) stays OFF unless explicitly enabled (decision: free route).
    use_kite_history: bool = _flag("MM_USE_KITE_HISTORY", False)

    # Polite crawling: <= 1 request/second per host, real User-Agent, cache.
    crawl_min_interval_s: float = float(os.environ.get("MM_CRAWL_MIN_INTERVAL", "1.0"))
    user_agent: str = os.environ.get(
        "MM_USER_AGENT",
        "MarketMentor/0.1 (personal portfolio tool; +local)",
    )

    api_host: str = os.environ.get("MM_API_HOST", "127.0.0.1")
    api_port: int = int(os.environ.get("MM_API_PORT", "8787"))


settings = Settings()
