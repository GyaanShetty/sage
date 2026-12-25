"""Test the /learn/cards endpoint (full cards + review status + grading)."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
VALID = {"new", "due", "scheduled"}


def test_learn_cards_returns_full_cards_with_status():
    r = client.get("/learn/cards")
    assert r.status_code == 200
    cards = r.json()
    assert len(cards) >= 4
    pe = next(c for c in cards if c["slug"] == "pe-ratio")
    assert pe["title"] and pe["body_md"] and len(pe["quiz"]) == 3
    assert all(c["status"] in VALID for c in cards)


def test_grading_a_card_schedules_it_out_of_due():
    # Grade "easy" -> the card is scheduled in the future, not 'due' or 'new'.
    client.post("/learn/grade", json={"slug": "pe-ratio", "grade": 5})
    pe = next(c for c in client.get("/learn/cards").json() if c["slug"] == "pe-ratio")
    assert pe["status"] == "scheduled"
    assert pe["due_date"] is not None
