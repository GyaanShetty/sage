from datetime import date, timedelta

from app.alerts import big_move_alerts, drift_alerts, filing_alerts
from app.crawlers.news import parse_rss, _clean
from app.entity_linking import link_text, build_universe

RSS = """<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>Infosys Q4 results beat estimates</title>
    <link>https://example.com/infy-q4</link>
    <pubDate>Mon, 10 May 2024 09:30:00 +0530</pubDate>
    <description>&lt;p&gt;Infosys reported strong margins.&lt;/p&gt;</description>
  </item>
  <item>
    <title>Reliance announces bonus</title>
    <link>https://example.com/ril-bonus</link>
    <pubDate>Mon, 10 May 2024 10:00:00 +0530</pubDate>
    <description>Details inside.</description>
  </item>
</channel></rss>"""


def test_rss_parse_and_clean():
    items = parse_rss(RSS)
    assert len(items) == 2
    assert items[0].title == "Infosys Q4 results beat estimates"
    assert items[0].url == "https://example.com/infy-q4"
    assert items[0].published_at.startswith("2024-05-10T04:00")  # +0530 -> UTC
    assert _clean("<p>Hello  world</p>") == "Hello world"


def test_entity_linking_matches_aliases():
    uni = build_universe(["INFY", "RELIANCE"])
    assert link_text("Infosys Q4 results beat estimates", uni) == ["INFY"]
    assert set(link_text("Reliance and Infosys rally", uni)) == {"INFY", "RELIANCE"}
    assert link_text("Some unrelated headline", uni) == []


def test_big_move_alert_on_outlier():
    base = date(2024, 1, 1)
    # 30 days wiggling gently around 100 (small, non-zero variance)...
    series = [(base + timedelta(days=i), 100.0 + (i % 2)) for i in range(30)]
    # ...then a huge jump that dwarfs the historical daily std-dev.
    series.append((base + timedelta(days=30), 130.0))  # ~+29% spike
    alerts = big_move_alerts({"INFY": series})
    assert len(alerts) == 1
    assert alerts[0]["kind"] == "big_move"
    assert "INFY" in alerts[0]["message"]


def test_big_move_ignores_insufficient_history():
    series = [(date(2024, 1, 1), 100.0), (date(2024, 1, 2), 130.0)]
    assert big_move_alerts({"X": series}) == []


def test_filing_alert_only_for_holdings():
    filings = [
        {"symbol": "INFY", "kind": "results", "title": "Q4", "url": "u1"},
        {"symbol": "ZZZZ", "kind": "results", "title": "Q4", "url": "u2"},
    ]
    out = filing_alerts(filings, {"INFY"})
    assert len(out) == 1 and out[0]["symbol"] == "INFY"


def test_drift_alert_past_threshold():
    out = drift_alerts({"IT": 40.0}, {"IT": 25.0}, threshold_pp=5.0)
    assert len(out) == 1 and out[0]["kind"] == "drift"
    assert drift_alerts({"IT": 27.0}, {"IT": 25.0}) == []
