from datetime import date

from app.analytics.ratios import pe, pb, roe, debt_to_equity
from app.mf import look_through, combined_exposure
from app.models import Transaction
from app.tax import (
    match_fifo, realised_summary, unrealised_view, estimate_tax,
)


# ---- ratios ----
def test_ratios():
    assert pe(1500, 60) == 25.0
    assert pe(1500, 0) is None
    assert pb(1500, 300) == 5.0
    assert roe(180, 1000) == 0.18
    assert debt_to_equity(500, 1000) == 0.5


# ---- tax: FIFO lot matching ----
def _txns():
    return [
        Transaction(symbol="INFY", type="buy", quantity=10, price=1000,
                    trade_date=date(2022, 1, 1), source="t"),
        Transaction(symbol="INFY", type="buy", quantity=10, price=1200,
                    trade_date=date(2023, 6, 1), source="t"),
        # sell 15: 10 from the 2022 lot (LTCG) + 5 from the 2023 lot (STCG)
        Transaction(symbol="INFY", type="sell", quantity=15, price=1500,
                    trade_date=date(2023, 10, 1), source="t"),
    ]


def test_fifo_splits_ltcg_and_stcg():
    realised, open_lots = match_fifo(_txns())
    terms = sorted((r.term, r.qty) for r in realised)
    assert ("LTCG", 10) in terms      # 2022 lot held > 1y
    assert ("STCG", 5) in terms       # 2023 lot held < 1y
    # 5 units of the 2023 lot remain open
    assert len(open_lots) == 1 and abs(open_lots[0].qty - 5) < 1e-9


def test_realised_summary_amounts():
    realised, _ = match_fifo(_txns())
    s = realised_summary(realised)
    assert s["LTCG"] == 10 * (1500 - 1000)   # 5000
    assert s["STCG"] == 5 * (1500 - 1200)    # 1500


def test_unrealised_view_and_harvest():
    _, open_lots = match_fifo(_txns())
    # current price below the 1200 cost -> unrealised loss -> harvest candidate
    view = unrealised_view(open_lots, {"INFY": 1100}, today=date(2023, 10, 2))
    assert view["loss_harvest_candidates"]
    assert view["loss_harvest_candidates"][0]["symbol"] == "INFY"


def test_estimate_tax_applies_exemption():
    out = estimate_tax({"STCG": 1500, "LTCG": 5000}, stcg_rate=0.20,
                       ltcg_rate=0.125, ltcg_exemption=125000)
    assert out["stcg_tax"] == 300.0      # 1500 * 0.20
    assert out["ltcg_tax"] == 0.0        # 5000 below the exemption


# ---- MF look-through ----
def test_look_through_explodes_weights():
    exp = look_through({"IDX1": 100000}, {"IDX1": {"INFY": 10, "RELIANCE": 8}})
    assert exp["INFY"] == 10000.0
    assert exp["RELIANCE"] == 8000.0


def test_combined_exposure_merges_direct_and_fund():
    out = combined_exposure(
        direct_equity={"INFY": 20000},
        fund_values={"IDX1": 100000},
        fund_weights={"IDX1": {"INFY": 10}},
    )
    assert out["exposure_value"]["INFY"] == 30000.0
    assert round(sum(out["exposure_pct"].values()), 1) == 100.0
