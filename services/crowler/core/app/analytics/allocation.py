"""Portfolio allocation + XIRR aggregation — deterministic code, no LLM.

Sector / market-cap classification is a small bundled static map for M1 (NSE
symbols). Later milestones replace it with data pulled from exchange filings.
"""
from __future__ import annotations

from datetime import date

from app.analytics.xirr import xirr
from app.models import Holding, Transaction

# Minimal bundled classification for the sample set + common large caps.
# dimension -> symbol -> bucket. Unknown symbols fall into "Unclassified".
SECTOR_MAP: dict[str, str] = {
    "INFY": "IT",
    "TCS": "IT",
    "HDFCBANK": "Financials",
    "ICICIBANK": "Financials",
    "RELIANCE": "Energy",
    "ITC": "FMCG",
}

CAP_MAP: dict[str, str] = {
    "INFY": "Large",
    "TCS": "Large",
    "HDFCBANK": "Large",
    "RELIANCE": "Large",
    "ITC": "Large",
}


def _classify(symbol: str, mapping: dict[str, str]) -> str:
    return mapping.get(symbol.upper(), "Unclassified")


def allocation(holdings: list[Holding], dimension: str = "stock") -> dict[str, float]:
    """Percentage allocation by market value across a dimension.

    dimension: 'stock' | 'sector' | 'cap'. Holdings without a last_price are
    valued at avg_cost so the view is never empty.
    """
    buckets: dict[str, float] = {}
    total = 0.0
    for h in holdings:
        mv = h.market_value if h.market_value is not None else h.invested
        total += mv
        if dimension == "sector":
            key = _classify(h.symbol, SECTOR_MAP)
        elif dimension == "cap":
            key = _classify(h.symbol, CAP_MAP)
        else:
            key = h.symbol.upper()
        buckets[key] = buckets.get(key, 0.0) + mv
    if total <= 0:
        return {}
    return {k: round(100.0 * v / total, 2) for k, v in sorted(
        buckets.items(), key=lambda kv: -kv[1])}


def _flows_for_symbol(
    txns: list[Transaction], current_value: float, as_of: date
) -> list[tuple[date, float]]:
    flows: list[tuple[date, float]] = []
    for t in txns:
        amt = -(t.quantity * t.price + t.fees) if t.type == "buy" else (
            t.quantity * t.price - t.fees)
        flows.append((t.trade_date, amt))
    if current_value:
        flows.append((as_of, current_value))
    return flows


def holding_xirr(
    holdings: list[Holding], txns: list[Transaction], as_of: date | None = None
) -> dict[str, float | None]:
    """Per-symbol and overall XIRR. 'overall' key holds the portfolio figure."""
    as_of = as_of or date.today()
    by_symbol: dict[str, list[Transaction]] = {}
    for t in txns:
        by_symbol.setdefault(t.symbol.upper(), []).append(t)

    mv_by_symbol: dict[str, float] = {}
    for h in holdings:
        mv = h.market_value if h.market_value is not None else h.invested
        mv_by_symbol[h.symbol.upper()] = mv

    result: dict[str, float | None] = {}
    all_flows: list[tuple[date, float]] = []
    for sym, ts in by_symbol.items():
        cur = mv_by_symbol.get(sym, 0.0)
        flows = _flows_for_symbol(ts, cur, as_of)
        all_flows.extend(flows)
        result[sym] = xirr(flows)

    result["overall"] = xirr(all_flows) if all_flows else None
    return result
