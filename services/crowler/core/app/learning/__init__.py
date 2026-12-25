"""Learning engine: concepts, spaced repetition, journal, 'explain like I hold it'."""
from __future__ import annotations

import json
from datetime import date, timedelta

from app.db import utc_now
from app.learning.curriculum import CURRICULUM, BY_SLUG, ConceptCard
from app.learning.srs import SRSState, review


def seed_concepts(conn) -> int:
    for c in CURRICULUM:
        conn.execute(
            """
            INSERT INTO concepts (slug, title, body_md, curriculum_node, trigger_rule)
            VALUES (?,?,?,?,?)
            ON CONFLICT(slug) DO UPDATE SET
                title=excluded.title, body_md=excluded.body_md,
                curriculum_node=excluded.curriculum_node,
                trigger_rule=excluded.trigger_rule
            """,
            (c.slug, c.title, c.body_md, c.curriculum_node, json.dumps(c.trigger_rule)),
        )
    conn.commit()
    return len(CURRICULUM)


def _load_state(conn, slug: str) -> SRSState:
    row = conn.execute("SELECT * FROM concept_reviews WHERE slug=?", (slug,)).fetchone()
    if not row:
        return SRSState()
    return SRSState(
        ease=row["ease"], interval=row["interval"],
        repetitions=row["repetitions"],
        due_date=date.fromisoformat(row["due_date"]) if row["due_date"] else None,
    )


def grade_concept(conn, slug: str, grade: int, today: date | None = None) -> SRSState:
    """Record a quiz result and advance the SM-2 schedule."""
    if slug not in BY_SLUG:
        raise KeyError(slug)
    new = review(_load_state(conn, slug), grade, today)
    conn.execute(
        """
        INSERT INTO concept_reviews
            (slug, ease, interval, repetitions, due_date, last_grade, updated_at)
        VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(slug) DO UPDATE SET
            ease=excluded.ease, interval=excluded.interval,
            repetitions=excluded.repetitions, due_date=excluded.due_date,
            last_grade=excluded.last_grade, updated_at=excluded.updated_at
        """,
        (slug, new.ease, new.interval, new.repetitions,
         new.due_date.isoformat() if new.due_date else None, grade, utc_now()),
    )
    conn.commit()
    return new


def due_reviews(conn, today: date | None = None) -> list[str]:
    today = today or date.today()
    rows = conn.execute(
        "SELECT slug FROM concept_reviews WHERE due_date IS NOT NULL "
        "AND due_date <= ? ORDER BY due_date", (today.isoformat(),)
    ).fetchall()
    return [r["slug"] for r in rows]


def explain_like_i_hold_it(metric: str, holding: dict) -> dict:
    """Deterministic 'what does this mean for me?' card: the concept plus the
    user's actual numbers and a worked calculation. No LLM, no advice."""
    metric = metric.lower()
    if metric == "pe":
        card = BY_SLUG["pe-ratio"]
        price = holding.get("last_price") or holding.get("avg_cost")
        eps = holding.get("eps")
        worked = None
        if price and eps:
            worked = f"{holding['symbol']}: P/E = ₹{price:.0f} ÷ ₹{eps:.1f} EPS = {price / eps:.1f}×"
        elif price:
            worked = (f"{holding['symbol']}: P/E = ₹{price:.0f} ÷ EPS — EPS not "
                      "yet loaded (needs the fundamentals source, M6).")
        return {"concept": card.slug, "title": card.title, "body_md": card.body_md,
                "your_numbers": worked, "quiz": card.quiz}
    # default: just hand back the matching card if any
    from app.learning.curriculum import cards_for_event
    cards = cards_for_event("metric_view", metric=metric)
    c = cards[0] if cards else None
    return {"concept": c.slug if c else None,
            "title": c.title if c else None,
            "body_md": c.body_md if c else "No concept card for this metric yet.",
            "your_numbers": None, "quiz": c.quiz if c else []}


def add_journal_entry(conn, symbol: str, thesis: str, today: date | None = None) -> int:
    """Record a 2-line thesis before acting; schedule 3/6/12-month resurfaces."""
    today = today or date.today()
    cur = conn.execute(
        """
        INSERT INTO journal
            (symbol, thesis, created_at, resurface_3m, resurface_6m, resurface_12m)
        VALUES (?,?,?,?,?,?)
        """,
        (symbol.upper(), thesis, today.isoformat(),
         (today + timedelta(days=91)).isoformat(),
         (today + timedelta(days=182)).isoformat(),
         (today + timedelta(days=365)).isoformat()),
    )
    conn.commit()
    return cur.lastrowid


def journal_due(conn, today: date | None = None) -> list[dict]:
    """Journal entries whose 3/6/12-month checkpoint has arrived."""
    today = (today or date.today()).isoformat()
    rows = conn.execute(
        "SELECT * FROM journal WHERE resurface_3m <= ? OR resurface_6m <= ? "
        "OR resurface_12m <= ?", (today, today, today)).fetchall()
    return [dict(r) for r in rows]
