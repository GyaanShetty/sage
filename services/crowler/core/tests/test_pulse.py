"""Tests for market breadth (pulse)."""
from __future__ import annotations

from app.db import connect
from app.markets import market_pulse


def _seed(conn, rows):
    conn.execute("DELETE FROM prices")
    for sym, op, cl in rows:
        conn.execute(
            "INSERT INTO prices (symbol, exchange, date, open, high, low, close, "
            "volume, source, fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
            (sym, "NSE", "2026-12-21", op, max(op, cl), min(op, cl), cl, 1000,
             "test", "2026-12-21T00:00:00"),
        )


def test_pulse_counts_and_extremes():
    conn = connect()
    try:
        _seed(conn, [
            ("UP1", 100, 110),   # +10%
            ("UP2", 100, 105),   # +5%
            ("DN1", 100, 80),    # -20%
            ("FLAT", 100, 100),  # 0%
        ])
        p = market_pulse(conn)
        assert p["total"] == 4
        assert p["advancers"] == 2
        assert p["decliners"] == 1
        assert p["unchanged"] == 1
        assert p["breadth_pct"] == 50.0
        assert p["top_gainer"]["symbol"] == "UP1" and p["top_gainer"]["change_pct"] == 10.0
        assert p["top_loser"]["symbol"] == "DN1" and p["top_loser"]["change_pct"] == -20.0
    finally:
        conn.rollback(); conn.close()


def test_pulse_empty_universe():
    conn = connect()
    try:
        conn.execute("DELETE FROM prices")
        p = market_pulse(conn)
        assert p["total"] == 0 and p["advancers"] == 0 and p["top_gainer"] is None
    finally:
        conn.rollback(); conn.close()
