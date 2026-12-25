"""Tests for the research-digest flow (grounding, profile mapping, no buy-list)."""
from __future__ import annotations

import app.digest as digest
from app.digest import DISCLAIMER, _profile_for, build_digest
from app.db import connect


def _seed(conn):
    conn.execute("DELETE FROM news")
    conn.execute(
        "INSERT INTO news (title, url, published_at, source, fetched_at) VALUES "
        "(?,?,?,?,?)",
        ("RBI holds repo rate steady", "http://x/1", "2026-12-21T10:00:00+00:00",
         "Test Wire", "2026-12-21T10:05:00+00:00"),
    )


def test_profile_mapping():
    assert _profile_for("short", "low") == "conservative"
    assert _profile_for("medium", "medium") == "balanced"
    assert _profile_for("long", "high") == "aggressive"
    # defaults for unknown inputs land on balanced
    assert _profile_for("???", "???") == "balanced"


def test_digest_template_is_grounded(monkeypatch):
    monkeypatch.setattr(digest, "get_llm",
                        lambda provider=None: (_ for _ in ()).throw(RuntimeError("no key")))
    conn = connect()
    try:
        _seed(conn)
        d = build_digest(conn, goal_text="Retire by 55", horizon="long",
                         risk="high", monthly_amount=25000, constraints="no tobacco")
        assert d["mode"] == "template"
        assert d["profile"] == "aggressive"
        # grounded: echoes the plan + uses the model's real numbers
        assert "Retire by 55" in d["digest_md"]
        assert "80%" in d["digest_md"] and "Aggressive" in d["digest_md"]
        # the scanned headline is attached as a citable source
        assert any("RBI holds repo rate steady" == s["title"] for s in d["sources"])
        assert d["digest_md"].rstrip().endswith(DISCLAIMER + "_")
    finally:
        conn.rollback(); conn.close()


def test_digest_never_lists_securities_to_buy(monkeypatch):
    """The template must not turn movers into buy/sell suggestions."""
    monkeypatch.setattr(digest, "get_llm",
                        lambda provider=None: (_ for _ in ()).throw(RuntimeError("no key")))
    conn = connect()
    try:
        _seed(conn)
        d = build_digest(conn, goal_text="grow wealth", horizon="medium", risk="medium")
        body = d["digest_md"].lower()
        for banned in ("buy ", "sell ", "price target"):
            assert banned not in body, f"digest should not contain {banned!r}"
    finally:
        conn.rollback(); conn.close()


def test_digest_llm_path(monkeypatch):
    class Stub:
        def generate(self, system, user, *, max_tokens=900):
            class R:
                text = "## A fitting allocation framework\nReasoned prose.\n\n" + DISCLAIMER
                model = "stub-model"
            return R()
    monkeypatch.setattr(digest, "get_llm", lambda provider=None: Stub())
    conn = connect()
    try:
        _seed(conn)
        d = build_digest(conn, goal_text="x", horizon="medium", risk="low")
        assert d["mode"] == "llm" and d["model"] == "stub-model"
        assert "Reasoned prose." in d["digest_md"]
    finally:
        conn.rollback(); conn.close()
