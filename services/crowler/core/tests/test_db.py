"""Opening the file from several requests at once."""
from __future__ import annotations

import threading

from app import hosted
from app.db import session


def ask_together(path, n=8):
    """Everything that went wrong when `n` requests opened the file at once."""
    wrong, start = [], threading.Barrier(n)

    def one():
        start.wait()
        try:
            with session(path) as conn:
                conn.execute("SELECT count(*) FROM prices").fetchone()
        except Exception as e:  # noqa: BLE001
            wrong.append(repr(e))

    threads = [threading.Thread(target=one) for _ in range(n)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return wrong


def test_the_first_questions_can_arrive_together(tmp_path):
    # SAGE opens its Stocks page with four at once.
    assert [w for i in range(40) for w in ask_together(tmp_path / f"{i}.db")] == []


def test_so_can_the_first_ones_after_a_restore(tmp_path, monkeypatch):
    monkeypatch.setattr("app.config.DB_PATH", tmp_path / "saved.db")
    with session():
        pass
    body = hosted._snapshot()
    wrong = []
    for i in range(40):
        monkeypatch.setattr("app.config.DB_PATH", tmp_path / f"{i}.db")
        hosted._restore(body)
        wrong += ask_together(None)
    assert wrong == []
