"""Tests for the portfolio X-ray (concentration + diversification score)."""
from __future__ import annotations

from app.analytics.xray import (
    diversification_score, effective_count, hhi, xray,
)
from app.models import Holding


def _h(symbol, qty, price):
    return Holding(symbol=symbol, quantity=qty, avg_cost=price, last_price=price,
                   as_of="2026-12-21", source="test")


def test_hhi_and_effective_count():
    assert hhi({"A": 25, "B": 25, "C": 25, "D": 25}) == 0.25
    assert effective_count(0.25) == 4.0
    assert hhi({"A": 100}) == 1.0
    assert effective_count(1.0) == 1.0
    assert effective_count(0.0) == 0.0


def test_score_equal_weight_is_max_single_holding_is_min():
    equal = {"A": 25, "B": 25, "C": 25, "D": 25}
    assert diversification_score(equal, equal) == 100
    assert diversification_score({"A": 100}, {"IT": 100}) == 0


def test_xray_diversified_book_scores_high():
    # Four equal names across four sectors -> maximally spread for 4 holdings.
    hs = [_h("INFY", 10, 100), _h("HDFCBANK", 10, 100),
          _h("RELIANCE", 10, 100), _h("ITC", 10, 100)]
    x = xray(hs)
    assert x["score"] == 100
    assert x["grade"] == "A"
    c = x["concentration"]
    assert c["num_stocks"] == 4 and c["num_sectors"] == 4
    assert c["effective_stocks"] == 4.0
    # Absolute thresholds still flag: 25% each > 10% single-stock cap,
    # and only 4 effective names (< 8 target).
    texts = " ".join(f["text"] for f in x["flags"])
    assert "single-stock guideline" in texts
    assert "equal-weight names" in texts


def test_xray_concentrated_book_scores_low_and_flags():
    hs = [_h("INFY", 90, 100), _h("TCS", 3, 100), _h("HDFCBANK", 3, 100),
          _h("RELIANCE", 2, 100), _h("ITC", 2, 100)]  # INFY ~90%
    x = xray(hs)
    assert x["score"] < 30
    c = x["concentration"]
    assert c["top_holding"]["name"] == "INFY" and c["top_holding"]["weight"] == 90.0
    # IT (INFY+TCS) is the top sector and is well over the 30% cap.
    assert c["top_sector"]["name"] == "IT"
    levels = {f["level"] for f in x["flags"]}
    assert "warn" in levels
    texts = " ".join(f["text"] for f in x["flags"])
    assert "single-stock guideline" in texts
    assert "single-sector guideline" in texts


def test_xray_empty():
    x = xray([])
    assert x["score"] == 0 and x["grade"] == "E" and x["concentration"] == {}
