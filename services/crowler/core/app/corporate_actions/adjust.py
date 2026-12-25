"""Corporate-action-aware price adjustment so returns are correct.

Computes a back-adjustment factor for each price bar from splits and bonuses
(and optionally dividends) on/after that bar's date. Raw `close` is preserved;
the adjusted series is written to `adj_close`.

Split 1->5 (ratio_from=1, ratio_to=5): pre-split prices divide by 5.
Bonus 1:1 (ratio_from=1, ratio_to=1 extra): total shares multiply, so prices
scale by old/(old+new) = from/(from+to).
"""
from __future__ import annotations

from datetime import date

from app.models import CorporateAction, PriceBar


def _event_factor(ca: CorporateAction) -> float:
    """Multiplicative factor applied to all prices strictly before ex_date."""
    if ca.type == "split" and ca.ratio_from and ca.ratio_to:
        # price scales by from/to (e.g. 1/5 for a 1->5 split)
        return ca.ratio_from / ca.ratio_to
    if ca.type == "bonus" and ca.ratio_from is not None and ca.ratio_to is not None:
        # ratio_to bonus shares for every ratio_from held
        return ca.ratio_from / (ca.ratio_from + ca.ratio_to)
    return 1.0


def adjustment_factor(actions: list[CorporateAction], on: date) -> float:
    """Cumulative factor for a bar dated `on`: product of all events with
    ex_date strictly after `on` (price-affecting events yet to come)."""
    factor = 1.0
    for ca in actions:
        if ca.type == "dividend":
            continue  # price-return adjustment; dividends handled in total-return
        if ca.ex_date > on:
            factor *= _event_factor(ca)
    return factor


def adjust_bars(
    bars: list[PriceBar], actions: list[CorporateAction]
) -> list[tuple[PriceBar, float]]:
    """Return (bar, adj_close) pairs. Idempotent and pure."""
    out: list[tuple[PriceBar, float]] = []
    for b in bars:
        f = adjustment_factor(actions, b.date)
        out.append((b, round(b.close * f, 6)))
    return out
