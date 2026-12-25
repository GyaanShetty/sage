"""Mutual-fund look-through: see the underlying stocks inside your funds.

Combines direct equity exposure with the look-through exposure from funds, so
e.g. INFY held directly plus INFY inside an index fund shows as one number.
Fund composition comes from monthly AMC portfolio disclosures (SEBI-mandated);
this module does the aggregation given that data.
"""
from __future__ import annotations

from collections import defaultdict


def look_through(fund_values: dict[str, float],
                 fund_weights: dict[str, dict[str, float]]) -> dict[str, float]:
    """Explode fund rupee-values into underlying stock rupee-values.

    fund_values:  scheme_code -> rupees invested in that fund
    fund_weights: scheme_code -> {symbol: weight_pct}
    Returns symbol -> rupees of look-through exposure.
    """
    exposure: dict[str, float] = defaultdict(float)
    for scheme, value in fund_values.items():
        weights = fund_weights.get(scheme, {})
        for symbol, pct in weights.items():
            exposure[symbol.upper()] += value * (pct / 100.0)
    return {k: round(v, 2) for k, v in exposure.items()}


def combined_exposure(direct_equity: dict[str, float],
                      fund_values: dict[str, float],
                      fund_weights: dict[str, dict[str, float]]) -> dict[str, float]:
    """Merge direct equity (symbol -> value) with fund look-through."""
    merged: dict[str, float] = defaultdict(float)
    for sym, val in direct_equity.items():
        merged[sym.upper()] += val
    for sym, val in look_through(fund_values, fund_weights).items():
        merged[sym] += val
    total = sum(merged.values())
    return {
        "exposure_value": {k: round(v, 2) for k, v in
                           sorted(merged.items(), key=lambda kv: -kv[1])},
        "exposure_pct": ({k: round(100 * v / total, 2) for k, v in
                          sorted(merged.items(), key=lambda kv: -kv[1])}
                         if total else {}),
    }
