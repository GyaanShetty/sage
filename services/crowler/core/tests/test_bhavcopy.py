from app.crawlers.bhavcopy import parse_udiff_csv

SAMPLE = """TradDt,BizDt,Sgmt,Src,FinInstrmTp,TckrSymb,SctySrs,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol
2024-05-10,2024-05-10,CM,NSE,STK,INFY,EQ,1450.00,1465.50,1440.10,1458.75,1234567
2024-05-10,2024-05-10,CM,NSE,STK,TCS,EQ,3800.00,3820.00,3780.00,3810.25,234567
2024-05-10,2024-05-10,CM,NSE,STK,SOMEBOND,GS,100.0,100.0,100.0,100.0,10
"""


def test_parses_equity_rows_only():
    bars = parse_udiff_csv(SAMPLE)
    symbols = {b.symbol for b in bars}
    assert symbols == {"INFY", "TCS"}  # GS series excluded


def test_parses_fields():
    bars = parse_udiff_csv(SAMPLE)
    infy = next(b for b in bars if b.symbol == "INFY")
    assert infy.close == 1458.75
    assert infy.open == 1450.00
    assert infy.volume == 1234567
    assert infy.date.isoformat() == "2024-05-10"
    assert infy.source == "nse_bhavcopy_udiff"
