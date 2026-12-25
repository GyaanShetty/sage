"""Broker adapters. Read-only by design: no order/trade methods exist here."""
from __future__ import annotations

from app.brokers.base import BrokerAdapter
from app.config import settings


def get_broker() -> BrokerAdapter:
    provider = settings.broker_provider.lower()
    if provider == "kite":
        from app.brokers.kite import KiteAdapter

        return KiteAdapter()
    from app.brokers.sample import SampleAdapter

    return SampleAdapter()
