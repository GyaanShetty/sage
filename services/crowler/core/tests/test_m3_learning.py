from datetime import date

from app.learning.srs import SRSState, review
from app.learning.curriculum import cards_for_event, BY_SLUG
from app.learning import explain_like_i_hold_it


def test_srs_first_correct_is_one_day():
    s = review(SRSState(), grade=4, today=date(2024, 1, 1))
    assert s.repetitions == 1 and s.interval == 1
    assert s.due_date == date(2024, 1, 2)


def test_srs_progression_1_6_then_scaled():
    today = date(2024, 1, 1)
    s = review(SRSState(), 5, today)          # rep1 -> 1
    s = review(s, 5, today)                   # rep2 -> 6
    assert s.interval == 6
    s3 = review(s, 5, today)                  # rep3 -> interval*ease
    assert s3.interval == round(6 * s.ease)


def test_srs_lapse_resets_to_one_day():
    today = date(2024, 1, 1)
    s = review(SRSState(), 5, today)
    s = review(s, 5, today)
    lapsed = review(s, grade=1, today=today)
    assert lapsed.repetitions == 0 and lapsed.interval == 1


def test_srs_ease_floor():
    s = SRSState(ease=1.3)
    for _ in range(5):
        s = review(s, grade=3)  # repeatedly hard
    assert s.ease >= 1.3


def test_trigger_on_results_event():
    cards = cards_for_event("results")
    assert any(c.slug == "reading-results" for c in cards)


def test_metric_trigger_filters_by_metric():
    cards = cards_for_event("metric_view", metric="pe")
    assert [c.slug for c in cards] == ["pe-ratio"]


def test_explain_pe_with_numbers():
    out = explain_like_i_hold_it("pe", {"symbol": "INFY", "last_price": 1500, "eps": 60})
    assert out["concept"] == "pe-ratio"
    assert "25.0" in out["your_numbers"]
    assert len(out["quiz"]) == 3


def test_every_concept_has_three_question_quiz():
    for c in BY_SLUG.values():
        assert len(c.quiz) == 3
        for q in c.quiz:
            assert 0 <= q["answer_idx"] < len(q["options"])
