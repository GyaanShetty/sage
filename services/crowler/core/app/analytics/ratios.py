"""Fundamental ratios — computed by us from filing inputs (never scraped as a
number from a third party, and never computed by the LLM)."""
from __future__ import annotations

from typing import Optional


def pe(price: float, eps: float) -> Optional[float]:
    return round(price / eps, 2) if eps else None


def pb(price: float, book_value_per_share: float) -> Optional[float]:
    return round(price / book_value_per_share, 2) if book_value_per_share else None


def roe(net_profit: float, shareholders_equity: float) -> Optional[float]:
    """Return on equity as a fraction (0.18 == 18%)."""
    return round(net_profit / shareholders_equity, 4) if shareholders_equity else None


def roce(ebit: float, capital_employed: float) -> Optional[float]:
    return round(ebit / capital_employed, 4) if capital_employed else None


def debt_to_equity(total_debt: float, shareholders_equity: float) -> Optional[float]:
    return round(total_debt / shareholders_equity, 2) if shareholders_equity else None
