"""Typed data models shared across the core."""
from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel


class Holding(BaseModel):
    symbol: str
    exchange: str = "NSE"
    isin: Optional[str] = None
    quantity: float
    avg_cost: float
    last_price: Optional[float] = None
    as_of: str
    source: str

    @property
    def invested(self) -> float:
        return self.quantity * self.avg_cost

    @property
    def market_value(self) -> Optional[float]:
        if self.last_price is None:
            return None
        return self.quantity * self.last_price


class Transaction(BaseModel):
    symbol: str
    exchange: str = "NSE"
    isin: Optional[str] = None
    type: Literal["buy", "sell"]
    quantity: float
    price: float
    fees: float = 0.0
    trade_date: date
    source: str


class PriceBar(BaseModel):
    symbol: str
    exchange: str = "NSE"
    date: date
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    close: float
    volume: Optional[float] = None
    source: str


class CorporateAction(BaseModel):
    symbol: str
    exchange: str = "NSE"
    type: Literal["split", "bonus", "dividend"]
    ratio_from: Optional[float] = None
    ratio_to: Optional[float] = None
    amount: Optional[float] = None
    ex_date: date
    record_date: Optional[date] = None
    source: str
