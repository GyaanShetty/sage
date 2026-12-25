"""SQLite engine + schema bootstrap.

Single-user, local-first. We start on SQLite only (DuckDB deferred until the
analytics tables actually get slow, per the M1 simplification).
"""
from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

import app.config as config

SCHEMA_PATH = Path(__file__).with_name("schema.sql")

# Switching a new file to WAL needs it to itself, and SQLite gives up at once
# rather than wait, so the first few requests must not all try together.
_first = threading.Lock()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect(db_path: Path | str | None = None) -> sqlite3.Connection:
    # Read the path live from config so a reloaded config (tests) is honoured.
    conn = sqlite3.connect(str(db_path or config.DB_PATH))
    conn.row_factory = sqlite3.Row
    with _first:
        conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_PATH.read_text())
    conn.commit()


@contextmanager
def session(db_path: Path | str | None = None) -> Iterator[sqlite3.Connection]:
    conn = connect(db_path)
    try:
        init_db(conn)
        yield conn
        conn.commit()
    finally:
        conn.close()
