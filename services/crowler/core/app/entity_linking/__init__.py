"""Map free text (news/filing titles) to tickers in holdings + watchlist."""
from __future__ import annotations

import re

# symbol -> list of names/aliases. Bundled for the sample set + common large
# caps; later milestones populate this from exchange master files.
SYMBOL_ALIASES: dict[str, list[str]] = {
    "INFY": ["Infosys"],
    "TCS": ["Tata Consultancy", "TCS"],
    "HDFCBANK": ["HDFC Bank"],
    "ICICIBANK": ["ICICI Bank"],
    "RELIANCE": ["Reliance Industries", "RIL", "Reliance"],
    "ITC": ["ITC"],
    "SBIN": ["State Bank of India", "SBI"],
    "WIPRO": ["Wipro"],
}


def _patterns(symbol: str, aliases: list[str]) -> list[re.Pattern]:
    terms = [symbol] + aliases
    out = []
    for t in terms:
        # word-boundary, case-insensitive; escape regex metachars
        out.append(re.compile(rf"\b{re.escape(t)}\b", re.IGNORECASE))
    return out


def link_text(text: str, universe: dict[str, list[str]] | None = None) -> list[str]:
    """Return symbols mentioned in `text`, restricted to the given universe
    (defaults to the bundled alias map). Deterministic, no network."""
    universe = universe or SYMBOL_ALIASES
    hits: list[str] = []
    for symbol, aliases in universe.items():
        for pat in _patterns(symbol, aliases):
            if pat.search(text):
                hits.append(symbol)
                break
    return hits


def build_universe(symbols: list[str]) -> dict[str, list[str]]:
    """Alias map limited to the user's holdings + watchlist symbols."""
    return {s: SYMBOL_ALIASES.get(s.upper(), []) for s in {x.upper() for x in symbols}}
