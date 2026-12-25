"""SM-2 spaced-repetition scheduling. Pure function, fully deterministic.

Grade scale 0-5 (SuperMemo-2):
  0-2 = incorrect (relearn), 3 = correct but hard, 4 = correct, 5 = easy.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass
class SRSState:
    ease: float = 2.5
    interval: int = 0          # days until next review
    repetitions: int = 0
    due_date: date | None = None


def review(state: SRSState, grade: int, today: date | None = None) -> SRSState:
    today = today or date.today()
    if not 0 <= grade <= 5:
        raise ValueError("grade must be 0..5")

    if grade < 3:
        # Lapse: relearn tomorrow, keep ease but reset progress.
        reps, interval = 0, 1
        ease = state.ease
    else:
        reps = state.repetitions + 1
        if reps == 1:
            interval = 1
        elif reps == 2:
            interval = 6
        else:
            interval = round(state.interval * state.ease)
        # SM-2 ease update
        ease = state.ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))
        ease = max(1.3, ease)

    return SRSState(
        ease=round(ease, 4),
        interval=interval,
        repetitions=reps,
        due_date=today + timedelta(days=interval),
    )
