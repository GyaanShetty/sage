"""Tests for the market-wide views (movers, search, symbol news)."""
from __future__ import annotations

from app.db import connect, session
from app.markets import latest_close, movers, search_tickers, symbol_news


def _insert_price(conn, symbol, d, open_, close, *, exchange="NSE", volume=1000):
    conn.execute(
        "INSERT OR REPLACE INTO prices "
        "(symbol, exchange, date, open, high, low, close, volume, source, fetched_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        (symbol, exchange, d, open_, close, open_, close, volume, "test", "2026-12-21T00:00:00Z"),
    )


def test_movers_ranks_gainers_and_losers():
    with session() as conn:
        _insert_price(conn, "UP1", "2026-12-21", 100.0, 110.0)   # +10%
        _insert_price(conn, "UP2", "2026-12-21", 100.0, 105.0)   # +5%
        _insert_price(conn, "DN1", "2026-12-21", 100.0, 90.0)    # -10%
        _insert_price(conn, "DN2", "2026-12-21", 100.0, 97.0)    # -3%
        _insert_price(conn, "FLAT", "2026-12-21", 100.0, 100.0)  # 0% -> neither
        _insert_price(conn, "NULLOPEN", "2026-12-21", None, 50.0)  # skipped
        conn.commit()

        m = movers(conn, limit=5)

    assert m["date"] == "2026-12-21"
    assert [g["symbol"] for g in m["gainers"]] == ["UP1", "UP2"]
    assert m["gainers"][0]["change_pct"] == 10.0
    assert [l["symbol"] for l in m["losers"]] == ["DN1", "DN2"]
    assert m["losers"][0]["change_pct"] == -10.0
    syms = {g["symbol"] for g in m["gainers"]} | {l["symbol"] for l in m["losers"]}
    assert "FLAT" not in syms and "NULLOPEN" not in syms


def test_movers_empty_universe():
    # Verify the no-rows path without disturbing other tests' seeded prices:
    # delete inside a transaction we roll back, on our own connection.
    conn = connect()
    try:
        conn.execute("DELETE FROM prices")
        m = movers(conn)
        assert m == {"date": None, "basis": "intraday open-close", "gainers": [], "losers": []}
    finally:
        conn.rollback()
        conn.close()


def test_search_ranks_exact_then_prefix_then_substring():
    with session() as conn:
        for sym in ("INF", "INFY", "RELINFRA", "TCS"):
            _insert_price(conn, sym, "2026-12-21", 100.0, 101.0)
        conn.commit()
        res = search_tickers(conn, "inf", limit=10)
    order = [r["symbol"] for r in res]
    assert order[0] == "INF"          # exact
    assert order[1] == "INFY"         # prefix
    assert "RELINFRA" in order        # substring
    assert "TCS" not in order
    assert res[0]["close"] == 101.0


def test_search_empty_query_returns_nothing():
    with session() as conn:
        assert search_tickers(conn, "") == []
        assert search_tickers(conn, "   ") == []


def test_latest_close_and_symbol_news():
    with session() as conn:
        _insert_price(conn, "ZED", "2026-12-20", 50.0, 51.0)
        _insert_price(conn, "ZED", "2026-12-21", 51.0, 55.0)
        conn.execute(
            "INSERT INTO news (title, url, published_at, summary, source, fetched_at) "
            "VALUES (?,?,?,?,?,?)",
            ("ZED posts strong results", "http://x/1", "2026-12-21T09:00:00Z",
             "snippet", "test", "2026-12-21T09:00:00Z"),
        )
        nid = conn.execute("SELECT id FROM news WHERE url='http://x/1'").fetchone()["id"]
        conn.execute(
            "INSERT INTO entity_links (item_type, item_id, symbol) VALUES ('news', ?, 'ZED')",
            (nid,),
        )
        conn.commit()

        lc = latest_close(conn, "zed")
        news = symbol_news(conn, "ZED")

    assert lc["date"] == "2026-12-21" and lc["close"] == 55.0
    assert len(news) == 1 and news[0]["title"] == "ZED posts strong results"
