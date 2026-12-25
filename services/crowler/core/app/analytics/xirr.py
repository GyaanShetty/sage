"""XIRR (money-weighted return) — pure deterministic code, no LLM.

Cash flows are (date, amount) with the sign convention: money leaving you
(a buy) is negative, money coming to you (a sell, or the current market value
marked as a final inflow) is positive. Solves NPV(rate) = 0 with Newton's
method and a bisection fallback for robustness.
"""
from __future__ import annotations

from datetime import date

CashFlow = tuple[date, float]


def _xnpv(rate: float, flows: list[CashFlow]) -> float:
    t0 = flows[0][0]
    return sum(
        amt / (1.0 + rate) ** ((d - t0).days / 365.0) for d, amt in flows
    )


def _xnpv_deriv(rate: float, flows: list[CashFlow]) -> float:
    t0 = flows[0][0]
    total = 0.0
    for d, amt in flows:
        yrs = (d - t0).days / 365.0
        total -= yrs * amt / (1.0 + rate) ** (yrs + 1.0)
    return total


def xirr(flows: list[CashFlow], *, guess: float = 0.1) -> float | None:
    """Annualised money-weighted return. Returns None if it cannot be solved
    (e.g. no sign change in cash flows)."""
    flows = sorted(flows, key=lambda f: f[0])
    if len(flows) < 2:
        return None
    signs = {1 if amt > 0 else -1 for _, amt in flows if amt != 0}
    if len(signs) < 2:
        return None  # need both an outflow and an inflow

    # Newton's method
    rate = guess
    for _ in range(100):
        f = _xnpv(rate, flows)
        if abs(f) < 1e-7:
            return rate
        df = _xnpv_deriv(rate, flows)
        if df == 0:
            break
        new_rate = rate - f / df
        if new_rate <= -0.999999:
            break
        if abs(new_rate - rate) < 1e-9:
            return new_rate
        rate = new_rate

    # Bisection fallback on a wide bracket
    lo, hi = -0.9999, 10.0
    flo, fhi = _xnpv(lo, flows), _xnpv(hi, flows)
    if flo * fhi > 0:
        return None
    for _ in range(200):
        mid = (lo + hi) / 2.0
        fmid = _xnpv(mid, flows)
        if abs(fmid) < 1e-7:
            return mid
        if flo * fmid < 0:
            hi, fhi = mid, fmid
        else:
            lo, flo = mid, fmid
    return (lo + hi) / 2.0
