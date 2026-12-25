from datetime import date

from app.corporate_actions.adjust import adjust_bars, adjustment_factor
from app.models import CorporateAction, PriceBar


def _ca_split(ex):
    return CorporateAction(symbol="X", type="split", ratio_from=1, ratio_to=5,
                           ex_date=ex, source="test")


def test_split_halves_pre_split_prices():
    ca = _ca_split(date(2024, 1, 10))
    # bar before ex_date is adjusted down by 1/5; bar on/after is unchanged
    assert adjustment_factor([ca], date(2024, 1, 9)) == 0.2
    assert adjustment_factor([ca], date(2024, 1, 10)) == 1.0


def test_bonus_scaling():
    ca = CorporateAction(symbol="X", type="bonus", ratio_from=1, ratio_to=1,
                         ex_date=date(2024, 1, 10), source="test")
    # 1:1 bonus -> pre prices scale by 1/(1+1) = 0.5
    assert adjustment_factor([ca], date(2024, 1, 9)) == 0.5


def test_dividend_does_not_affect_price_return():
    ca = CorporateAction(symbol="X", type="dividend", amount=10.0,
                         ex_date=date(2024, 1, 10), source="test")
    assert adjustment_factor([ca], date(2024, 1, 9)) == 1.0


def test_adjust_bars_pairs():
    ca = _ca_split(date(2024, 1, 10))
    bars = [
        PriceBar(symbol="X", date=date(2024, 1, 5), close=1000.0, source="t"),
        PriceBar(symbol="X", date=date(2024, 1, 15), close=210.0, source="t"),
    ]
    out = adjust_bars(bars, [ca])
    assert out[0][1] == 200.0   # pre-split adjusted
    assert out[1][1] == 210.0   # post-split unchanged
