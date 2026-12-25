"""Read helpers that turn stored rows back into typed models."""
from __future__ import annotations

from datetime import date

from app.models import Holding, Transaction


def load_holdings(conn) -> list[Holding]:
    rows = conn.execute("SELECT * FROM holdings").fetchall()
    return [
        Holding(
            symbol=r["symbol"], exchange=r["exchange"], isin=r["isin"],
            quantity=r["quantity"], avg_cost=r["avg_cost"],
            last_price=r["last_price"], as_of=r["as_of"], source=r["source"],
        )
        for r in rows
    ]


def load_transactions(conn) -> list[Transaction]:
    rows = conn.execute("SELECT * FROM transactions").fetchall()
    return [
        Transaction(
            symbol=r["symbol"], exchange=r["exchange"], isin=r["isin"],
            type=r["type"], quantity=r["quantity"], price=r["price"],
            fees=r["fees"], trade_date=date.fromisoformat(r["trade_date"]),
            source=r["source"],
        )
        for r in rows
    ]


def apply_latest_prices(conn, holdings: list[Holding]) -> list[Holding]:
    """Fill last_price from the most recent stored price bar when the broker
    did not supply one (the free bhavcopy path)."""
    for h in holdings:
        if h.last_price is not None:
            continue
        row = conn.execute(
            "SELECT close FROM prices WHERE symbol=? AND exchange=? "
            "ORDER BY date DESC LIMIT 1",
            (h.symbol, h.exchange),
        ).fetchone()
        if row:
            h.last_price = row["close"]
    return holdings
