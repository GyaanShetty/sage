"""Bundled sample portfolio so the app runs before a Kite key exists.

Data is fictional but realistic (NSE symbols, plausible costs). Used when
MM_BROKER=sample (the default).
"""
from __future__ import annotations

from datetime import date

from app.brokers.base import BrokerAdapter
from app.models import Holding, Transaction

_TODAY = date.today().isoformat()
_SRC = "sample"

_HOLDINGS = [
    # symbol, isin, qty, avg_cost, sector hint lives in analytics, not here
    ("INFY", "INE009A01021", 50, 1420.0),
    ("TCS", "INE467B01029", 20, 3350.0),
    ("HDFCBANK", "INE040A01034", 40, 1550.0),
    ("RELIANCE", "INE002A01018", 30, 2400.0),
    ("ITC", "INE154A01025", 100, 410.0),
]

_TRANSACTIONS = [
    ("INFY", "buy", 50, 1420.0, "2023-04-10"),
    ("TCS", "buy", 20, 3350.0, "2023-06-01"),
    ("HDFCBANK", "buy", 40, 1550.0, "2022-11-15"),
    ("RELIANCE", "buy", 30, 2400.0, "2024-01-20"),
    ("ITC", "buy", 100, 410.0, "2023-09-05"),
]


class SampleAdapter(BrokerAdapter):
    name = "sample"

    def fetch_holdings(self) -> list[Holding]:
        return [
            Holding(
                symbol=s, isin=isin, quantity=q, avg_cost=c,
                as_of=_TODAY, source=_SRC,
            )
            for (s, isin, q, c) in _HOLDINGS
        ]

    def fetch_transactions(self) -> list[Transaction]:
        return [
            Transaction(
                symbol=s, type=t, quantity=q, price=p,
                trade_date=date.fromisoformat(d), source=_SRC,
            )
            for (s, t, q, p, d) in _TRANSACTIONS
        ]
