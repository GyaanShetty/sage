from datetime import date

from app.analytics.xirr import xirr


def test_simple_one_year_doubling():
    flows = [(date(2023, 1, 1), -100.0), (date(2024, 1, 1), 110.0)]
    r = xirr(flows)
    assert r is not None
    assert abs(r - 0.10) < 1e-3  # ~10% over one year


def test_multiple_contributions():
    flows = [
        (date(2022, 1, 1), -1000.0),
        (date(2022, 7, 1), -500.0),
        (date(2024, 1, 1), 1800.0),
    ]
    r = xirr(flows)
    assert r is not None
    # NPV at the solved rate should be ~0
    from app.analytics.xirr import _xnpv

    assert abs(_xnpv(r, flows)) < 1e-4


def test_no_sign_change_returns_none():
    flows = [(date(2023, 1, 1), -100.0), (date(2024, 1, 1), -50.0)]
    assert xirr(flows) is None


def test_single_flow_returns_none():
    assert xirr([(date(2023, 1, 1), -100.0)]) is None
