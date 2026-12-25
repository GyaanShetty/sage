from app.crawlers.amfi import parse_navall
from app.crawlers.filings import parse_bse_announcements, _classify
from app.fundamentals import parse_fundamentals_csv, compute_ratios, store_fundamentals
from app.db import session

# Current AMFI layout: 8 columns (Plan/Option added before NAV/Date).
NAVALL = """Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date

Axis Mutual Fund

Open Ended Schemes ( Equity Scheme - Large Cap Fund )
119551;INF209K01VD6;-;ABSL Frontline Equity Fund;Direct Plan;Growth;450.1234;20-May-2024
119552;INF209K01VF1;-;ABSL Focused Fund;Regular Plan;IDCW;35.5;20-May-2024
120999;INF000000000;-;Broken Row NAV;Direct Plan;Growth;N.A.;20-May-2024
"""


def test_parse_navall_skips_headers_and_na():
    rows = parse_navall(NAVALL)
    codes = {r.scheme_code for r in rows}
    assert codes == {"119551", "119552"}   # header + N.A. row excluded
    r = next(x for x in rows if x.scheme_code == "119551")
    assert r.nav == 450.1234               # NAV read from the last-but-one column
    assert r.isin == "INF209K01VD6"
    assert r.date.isoformat() == "2024-05-20"


def test_bse_filing_parse_and_classify():
    payload = {"Table": [
        {"HEADLINE": "Audited Financial Results Q4", "ATTACHMENTNAME": "x.pdf",
         "SLONGNAME": "Infosys Ltd", "SCRIP_CD": 500209,
         "News_submission_dt": "2024-05-10T18:00:00"},
        {"HEADLINE": "", "ATTACHMENTNAME": "y.pdf"},  # dropped: no title
    ]}
    out = parse_bse_announcements(payload)
    assert len(out) == 1
    assert out[0].kind == "results"
    assert out[0].url.endswith("x.pdf")
    assert _classify("Board approves Dividend") == "corporate_action"


def test_fundamentals_csv_and_ratios(tmp_path, monkeypatch):
    monkeypatch.setenv("MM_DB_PATH", str(tmp_path / "f.db"))
    monkeypatch.setenv("MM_DATA_DIR", str(tmp_path))
    import importlib, app.config as config
    importlib.reload(config)

    csv_text = ("symbol,period,metric,value\n"
                "INFY,FY2024,eps,60\n"
                "INFY,FY2024,book_value,300\n"
                "INFY,FY2024,net_profit,180\n"
                "INFY,FY2024,shareholders_equity,1000\n"
                "INFY,FY2024,bogus_metric,999\n")
    rows = parse_fundamentals_csv(csv_text)
    assert len(rows) == 4  # bogus_metric dropped
    with session(str(tmp_path / "f.db")) as conn:
        store_fundamentals(conn, rows)
        r = compute_ratios(conn, "INFY", price=1500)
    assert r["pe"] == 25.0
    assert r["pb"] == 5.0
    assert r["roe"] == 0.18
