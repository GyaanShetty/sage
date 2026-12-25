"""Broker adapter interface.

HARD GUARDRAIL: this interface is read-only. There is deliberately no method to
place, modify or cancel an order. Other brokers (Upstox, Groww) can be added by
implementing this same interface.
"""
from __future__ import annotations

from abc import ABC, abstractmethod

from app.models import Holding, Transaction


class BrokerAdapter(ABC):
    name: str = "base"

    @abstractmethod
    def fetch_holdings(self) -> list[Holding]:
        """Current equity/ETF holdings. Read-only."""

    @abstractmethod
    def fetch_transactions(self) -> list[Transaction]:
        """Historical buy/sell transactions. Read-only."""
