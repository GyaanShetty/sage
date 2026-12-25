"""Glue: sync broker holdings/transactions into storage."""
from __future__ import annotations

from app.brokers import get_broker
from app.db import utc_now


def sync_portfolio(conn) -> dict[str, int]:
    broker = get_broker()
    now = utc_now()

    holdings = broker.fetch_holdings()
    for h in holdings:
        conn.execute(
            """
            INSERT INTO holdings
                (symbol, exchange, isin, quantity, avg_cost, last_price, as_of, source, fetched_at)
            VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(symbol, exchange) DO UPDATE SET
                isin=excluded.isin, quantity=excluded.quantity,
                avg_cost=excluded.avg_cost, last_price=excluded.last_price,
                as_of=excluded.as_of, source=excluded.source,
                fetched_at=excluded.fetched_at
            """,
            (h.symbol, h.exchange, h.isin, h.quantity, h.avg_cost,
             h.last_price, h.as_of, h.source, now),
        )

    txns = broker.fetch_transactions()
    conn.execute("DELETE FROM transactions WHERE source = ?", (broker.name,))
    for t in txns:
        conn.execute(
            """
            INSERT INTO transactions
                (symbol, exchange, isin, type, quantity, price, fees, trade_date, source, fetched_at)
            VALUES (?,?,?,?,?,?,?,?,?,?)
            """,
            (t.symbol, t.exchange, t.isin, t.type, t.quantity, t.price,
             t.fees, t.trade_date.isoformat(), t.source, now),
        )
    conn.commit()
    return {"holdings": len(holdings), "transactions": len(txns)}
