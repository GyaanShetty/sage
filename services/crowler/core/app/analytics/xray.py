"""Portfolio X-ray — concentration + a transparent diversification score.

All arithmetic is done here in code (never by an LLM). The score is derived
from the Herfindahl-Hirschman Index (HHI) of the portfolio's weights, measured
against an equal-weight reference. The threshold flags are common diversification
*rules of thumb* (not live index data and not personalized advice); the hard
numbers come from the owner's own holdings and live prices.
"""
from __future__ import annotations

from app.analytics.allocation import allocation
from app.models import Holding

# Diversification heuristics (rules of thumb, clearly not advice / not index data).
SINGLE_STOCK_CAP = 10.0    # %  — keep any one stock modest
SINGLE_SECTOR_CAP = 30.0   # %  — avoid over-weighting one sector
MIN_EFFECTIVE_STOCKS = 8.0 # effective (1/HHI) names for a "diversified" equity book


def hhi(weights_pct: dict[str, float]) -> float:
    """Herfindahl-Hirschman Index (0..1) from allocation percentages."""
    return round(sum((v / 100.0) ** 2 for v in weights_pct.values()), 4)


def effective_count(h: float) -> float:
    """Effective number of positions = 1 / HHI (equal-weight => N)."""
    return round(1.0 / h, 2) if h > 0 else 0.0


def _conc_norm(hhi_val: float, n: int) -> float:
    """Normalise HHI to 0 (equal-weight, best) .. 1 (all-in-one, worst)."""
    if n <= 1:
        return 1.0 if n == 1 else 0.0  # a single holding is maximally concentrated
    floor = 1.0 / n
    if hhi_val <= floor:
        return 0.0
    return round((hhi_val - floor) / (1.0 - floor), 4)


def diversification_score(stock_alloc: dict[str, float],
                          sector_alloc: dict[str, float]) -> int:
    """0..100. Weighted 60% stock-level, 40% sector-level de-concentration."""
    if not stock_alloc:
        return 0
    s_norm = _conc_norm(hhi(stock_alloc), len(stock_alloc))
    sec_norm = _conc_norm(hhi(sector_alloc), len(sector_alloc)) if sector_alloc else s_norm
    return round(100 * (1 - (0.6 * s_norm + 0.4 * sec_norm)))


def _grade(score: int) -> str:
    return ("A" if score >= 85 else "B" if score >= 70 else
            "C" if score >= 55 else "D" if score >= 40 else "E")


def xray(holdings: list[Holding]) -> dict:
    """Full portfolio X-ray: score, concentration stats, and sourced flags."""
    stock = allocation(holdings, "stock")
    sector = allocation(holdings, "sector")

    if not stock:
        return {
            "score": 0, "grade": "E",
            "concentration": {}, "flags": [],
            "benchmark": _benchmark(),
            "disclaimer": "Educational decision-support, not SEBI-registered advice.",
        }

    top_sym, top_sym_wt = next(iter(stock.items()))
    top_sec, top_sec_wt = next(iter(sector.items()))
    hhi_stock = hhi(stock)
    hhi_sector = hhi(sector)
    eff_stocks = effective_count(hhi_stock)

    flags: list[dict] = []
    if top_sym_wt > SINGLE_STOCK_CAP:
        flags.append({
            "level": "warn",
            "text": f"{top_sym} is {top_sym_wt:.1f}% of the book, above the "
                    f"{SINGLE_STOCK_CAP:.0f}% single-stock guideline.",
            "basis": "diversification heuristic",
        })
    if top_sec_wt > SINGLE_SECTOR_CAP:
        flags.append({
            "level": "warn",
            "text": f"{top_sec} is {top_sec_wt:.1f}% of the book, above the "
                    f"{SINGLE_SECTOR_CAP:.0f}% single-sector guideline.",
            "basis": "diversification heuristic",
        })
    if eff_stocks < MIN_EFFECTIVE_STOCKS:
        flags.append({
            "level": "info",
            "text": f"Effectively {eff_stocks:g} equal-weight names "
                    f"(target ≥ {MIN_EFFECTIVE_STOCKS:.0f} for a diversified book).",
            "basis": "diversification heuristic",
        })
    if len(sector) < 3:
        flags.append({
            "level": "info",
            "text": f"Only {len(sector)} sector(s) represented.",
            "basis": "diversification heuristic",
        })

    return {
        "score": diversification_score(stock, sector),
        "grade": _grade(diversification_score(stock, sector)),
        "concentration": {
            "hhi_stock": hhi_stock,
            "hhi_sector": hhi_sector,
            "effective_stocks": eff_stocks,
            "effective_sectors": effective_count(hhi_sector),
            "num_stocks": len(stock),
            "num_sectors": len(sector),
            "top_holding": {"name": top_sym, "weight": top_sym_wt},
            "top_sector": {"name": top_sec, "weight": top_sec_wt},
        },
        "flags": flags,
        "benchmark": _benchmark(),
        "disclaimer": "Educational decision-support, not SEBI-registered advice.",
    }


def _benchmark() -> dict:
    return {
        "single_stock_cap": SINGLE_STOCK_CAP,
        "single_sector_cap": SINGLE_SECTOR_CAP,
        "min_effective_stocks": MIN_EFFECTIVE_STOCKS,
        "basis": "equal-weight HHI reference + common diversification rules of thumb "
                 "(not live index weights, not personalized advice)",
    }
