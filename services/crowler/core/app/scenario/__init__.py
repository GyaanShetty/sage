"""Scenario sandbox — deterministic 'what if I move Rs X from A to B?'.

Shows the new allocation, concentration and a simple tax impact BEFORE any
action. No trades, no advice, no predictions.
"""
from __future__ import annotations

from app.analytics.allocation import SECTOR_MAP, allocation
from app.models import Holding


def _clone(holdings: list[Holding]) -> dict[str, Holding]:
    return {h.symbol.upper(): h.model_copy(deep=True) for h in holdings}


def apply_move(holdings: list[Holding], frm: str, to: str, amount: float) -> list[Holding]:
    """Return a NEW holdings list after moving `amount` (rupees of market value)
    from symbol `frm` into symbol `to`. Quantities adjust at last_price."""
    book = _clone(holdings)
    frm, to = frm.upper(), to.upper()
    if frm not in book:
        raise KeyError(f"not held: {frm}")
    src = book[frm]
    px_src = src.last_price or src.avg_cost
    if amount > (src.market_value or src.invested) + 1e-6:
        raise ValueError("move amount exceeds the position's value")
    src.quantity -= amount / px_src

    if to in book:
        dst = book[to]
        px_dst = dst.last_price or dst.avg_cost
        dst.quantity += amount / px_dst
    else:
        # new position bought at an assumed price = 1 unless caller sets it
        raise KeyError(f"destination not held (add it to holdings first): {to}")

    return [h for h in book.values() if h.quantity > 1e-9]


def _hhi(alloc: dict[str, float]) -> float:
    """Herfindahl concentration index (0..1) from allocation percentages."""
    return round(sum((v / 100.0) ** 2 for v in alloc.values()), 4)


def scenario(holdings: list[Holding], frm: str, to: str, amount: float,
             stcg_rate: float = 0.20, ltcg_rate: float = 0.125) -> dict:
    """Compare current vs hypothetical portfolio.

    Tax impact is a SIMPLE estimate on the realised gain from selling `amount`
    worth of `frm` at the short-term rate (worst case) — flagged as such. Real
    lot-level STCG/LTCG split lives in the tax view (M6). Rates are defaults you
    must verify against the current budget.
    """
    before = allocation(holdings, "sector")
    after_holdings = apply_move(holdings, frm, to, amount)
    after = allocation(after_holdings, "sector")

    src = next(h for h in holdings if h.symbol.upper() == frm.upper())
    px = src.last_price or src.avg_cost
    qty_sold = amount / px
    gain = qty_sold * (px - src.avg_cost)
    est_tax = round(max(0.0, gain) * stcg_rate, 2)

    return {
        "move": {"from": frm.upper(), "to": to.upper(), "amount": amount},
        "allocation_before": before,
        "allocation_after": after,
        "concentration_before": _hhi(before),
        "concentration_after": _hhi(after),
        "estimated_realised_gain": round(gain, 2),
        "estimated_tax_worst_case_stcg": est_tax,
        "note": ("Estimated tax assumes the whole gain is short-term (worst "
                 "case). See the tax view for the real LTCG/STCG split. "
                 "Not investment advice."),
    }
