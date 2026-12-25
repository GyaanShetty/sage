from datetime import date

from app.analytics.allocation import allocation, holding_xirr
from app.models import Holding, Transaction


def _holdings():
    return [
        Holding(symbol="INFY", quantity=10, avg_cost=1000, last_price=1500,
                as_of="2024-05-10", source="t"),
        Holding(symbol="HDFCBANK", quantity=10, avg_cost=1000, last_price=1500,
                as_of="2024-05-10", source="t"),
    ]


def test_allocation_by_stock_sums_to_100():
    alloc = allocation(_holdings(), "stock")
    assert round(sum(alloc.values()), 1) == 100.0
    assert alloc["INFY"] == 50.0


def test_allocation_by_sector():
    alloc = allocation(_holdings(), "sector")
    assert set(alloc) == {"IT", "Financials"}


def test_holding_xirr_positive_on_gain():
    hs = _holdings()
    txns = [
        Transaction(symbol="INFY", type="buy", quantity=10, price=1000,
                    trade_date=date(2023, 5, 10), source="t"),
        Transaction(symbol="HDFCBANK", type="buy", quantity=10, price=1000,
                    trade_date=date(2023, 5, 10), source="t"),
    ]
    res = holding_xirr(hs, txns, as_of=date(2024, 5, 10))
    assert res["overall"] is not None and res["overall"] > 0


def test_api_health_and_summary(monkeypatch, tmp_path):
    # Isolate DB per test run.
    import importlib
    monkeypatch.setenv("MM_DB_PATH", str(tmp_path / "t.db"))
    monkeypatch.setenv("MM_BROKER", "sample")
    import app.config as config
    importlib.reload(config)

    from fastapi.testclient import TestClient
    import app.main as main
    importlib.reload(main)

    client = TestClient(main.app)
    assert client.get("/health").json()["status"] == "ok"
    synced = client.post("/sync").json()
    assert synced["holdings"] == 5
    s = client.get("/portfolio/summary").json()
    assert s["num_holdings"] == 5
    assert "SEBI" in s["disclaimer"]
