-- Market Mentor storage schema (SQLite, local-first).
-- Every data-bearing row records its `source` and `fetched_at` (UTC ISO8601).

CREATE TABLE IF NOT EXISTS holdings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT NOT NULL,
    exchange    TEXT NOT NULL DEFAULT 'NSE',
    isin        TEXT,
    quantity    REAL NOT NULL,
    avg_cost    REAL NOT NULL,
    last_price  REAL,
    as_of       TEXT NOT NULL,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    UNIQUE(symbol, exchange)
);

CREATE TABLE IF NOT EXISTS transactions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT NOT NULL,
    exchange    TEXT NOT NULL DEFAULT 'NSE',
    isin        TEXT,
    type        TEXT NOT NULL CHECK (type IN ('buy', 'sell')),
    quantity    REAL NOT NULL,
    price       REAL NOT NULL,
    fees        REAL NOT NULL DEFAULT 0,
    trade_date  TEXT NOT NULL,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_txn_symbol ON transactions(symbol, trade_date);

CREATE TABLE IF NOT EXISTS prices (
    symbol      TEXT NOT NULL,
    exchange    TEXT NOT NULL DEFAULT 'NSE',
    date        TEXT NOT NULL,
    open        REAL,
    high        REAL,
    low         REAL,
    close       REAL NOT NULL,
    volume      REAL,
    adj_close   REAL,           -- corporate-action adjusted close
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    PRIMARY KEY (symbol, exchange, date)
);

CREATE TABLE IF NOT EXISTS corporate_actions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol      TEXT NOT NULL,
    exchange    TEXT NOT NULL DEFAULT 'NSE',
    type        TEXT NOT NULL CHECK (type IN ('split', 'bonus', 'dividend')),
    ratio_from  REAL,
    ratio_to    REAL,
    amount      REAL,
    ex_date     TEXT NOT NULL,
    record_date TEXT,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    UNIQUE(symbol, type, ex_date)
);

CREATE TABLE IF NOT EXISTS nav (
    scheme_code TEXT NOT NULL,
    isin        TEXT,
    nav         REAL NOT NULL,
    date        TEXT NOT NULL,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    PRIMARY KEY (scheme_code, date)
);

CREATE TABLE IF NOT EXISTS sources (
    name         TEXT PRIMARY KEY,
    last_run     TEXT,
    last_success TEXT,
    status       TEXT NOT NULL DEFAULT 'unknown',
    error        TEXT,
    next_run     TEXT
);

CREATE TABLE IF NOT EXISTS target_allocation (
    dimension   TEXT NOT NULL,
    key         TEXT NOT NULL,
    target_pct  REAL NOT NULL,
    PRIMARY KEY (dimension, key)
);

-- ---------------------------------------------------------------------------
-- M2: news, filings, entity linking, alerts, watchlist
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS watchlist (
    symbol   TEXT PRIMARY KEY,
    exchange TEXT NOT NULL DEFAULT 'NSE',
    added_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT NOT NULL,
    url          TEXT NOT NULL UNIQUE,
    published_at TEXT,
    summary      TEXT,            -- our own words / truncated; never full text
    source       TEXT NOT NULL,
    fetched_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS filings (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol       TEXT,
    title        TEXT NOT NULL,
    url          TEXT NOT NULL UNIQUE,
    kind         TEXT,            -- results | shareholding | announcement | other
    filed_at     TEXT,
    summary      TEXT,
    source       TEXT NOT NULL,
    fetched_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_links (
    item_type  TEXT NOT NULL CHECK (item_type IN ('news', 'filing')),
    item_id    INTEGER NOT NULL,
    symbol     TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 1.0,
    PRIMARY KEY (item_type, item_id, symbol)
);

CREATE TABLE IF NOT EXISTS alerts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kind        TEXT NOT NULL,   -- big_move | filing | results_date | drift
    symbol      TEXT,
    message     TEXT NOT NULL,
    severity    TEXT NOT NULL DEFAULT 'info',
    created_at  TEXT NOT NULL,
    dedup_key   TEXT UNIQUE,     -- prevents duplicate alerts
    acknowledged INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- M3: learning engine (concepts, spaced repetition, journal)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS concepts (
    slug            TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    body_md         TEXT NOT NULL,
    curriculum_node TEXT,         -- e.g. "valuation/pe"
    trigger_rule    TEXT          -- JSON describing when to surface it
);

CREATE TABLE IF NOT EXISTS concept_reviews (
    slug        TEXT PRIMARY KEY,
    ease        REAL NOT NULL DEFAULT 2.5,
    interval    INTEGER NOT NULL DEFAULT 0,   -- days
    repetitions INTEGER NOT NULL DEFAULT 0,
    due_date    TEXT,
    last_grade  INTEGER,
    updated_at  TEXT
);

CREATE TABLE IF NOT EXISTS journal (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol        TEXT NOT NULL,
    thesis        TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    resurface_3m  TEXT,
    resurface_6m  TEXT,
    resurface_12m TEXT,
    outcome_note  TEXT
);

-- ---------------------------------------------------------------------------
-- M4: grounded reviews
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    week_of      TEXT NOT NULL,
    report_md    TEXT NOT NULL,
    model        TEXT,
    citations    TEXT,            -- JSON list of grounding refs
    generated_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- M6: fundamentals + mutual-fund look-through
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fundamentals (
    symbol      TEXT NOT NULL,
    period      TEXT NOT NULL,    -- e.g. 2024Q4 or FY2024
    metric      TEXT NOT NULL,    -- eps | book_value | revenue | net_profit | ...
    value       REAL,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    PRIMARY KEY (symbol, period, metric)
);

CREATE TABLE IF NOT EXISTS fund_holdings (
    scheme_code TEXT NOT NULL,
    symbol      TEXT NOT NULL,    -- underlying equity
    weight_pct  REAL NOT NULL,    -- % of the fund in this stock
    as_of       TEXT,
    source      TEXT NOT NULL,
    fetched_at  TEXT NOT NULL,
    PRIMARY KEY (scheme_code, symbol, as_of)
);
