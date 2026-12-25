"""End-to-end API test across M1-M6 endpoints (no network, sample broker)."""
import importlib

import pytest


@pytest.fixture()
def client(monkeypatch, tmp_path):
    monkeypatch.setenv("MM_DB_PATH", str(tmp_path / "api.db"))
    monkeypatch.setenv("MM_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("MM_BROKER", "sample")
    import app.config as config
    importlib.reload(config)
    import app.main as main
    importlib.reload(main)
    from fastapi.testclient import TestClient
    c = TestClient(main.app)
    c.post("/sync")
    return c


def test_summary_and_allocation(client):
    s = client.get("/portfolio/summary").json()
    assert s["num_holdings"] == 5
    a = client.get("/portfolio/allocation?dimension=sector").json()
    assert round(sum(a["allocation"].values()), 0) == 100


def test_learning_flow(client):
    assert client.get("/learn/curriculum").json()
    g = client.post("/learn/grade", json={"slug": "pe-ratio", "grade": 5}).json()
    assert g["interval_days"] == 1
    due = client.get("/learn/due").json()
    assert "due_concepts" in due
    ex = client.get("/learn/explain?metric=pe&symbol=INFY").json()
    assert ex["concept"] == "pe-ratio"


def test_journal_and_scenario(client):
    jid = client.post("/journal", json={"symbol": "INFY", "thesis": "Cheap, steady"}).json()
    assert jid["id"] >= 1
    sc = client.post("/scenario", json={"frm": "INFY", "to": "ITC", "amount": 5000}).json()
    assert "allocation_after" in sc


def test_tax_view(client):
    t = client.get("/tax/view").json()
    assert "realised" in t and "unrealised_split" in t
    assert "Verify current tax rates" in t["disclaimer"]


def test_ticker_context(client):
    ctx = client.get("/ticker/INFY/context").json()
    assert ctx["symbol"] == "INFY"
    assert "portfolio" in ctx["fit"]
    assert ctx["learn"]
