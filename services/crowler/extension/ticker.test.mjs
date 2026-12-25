// Node built-in test runner: node --test ticker.test.mjs
import test from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { extractTicker, cleanup } = require("./ticker.js");

test("screener.in company URL", () => {
  assert.equal(
    extractTicker("www.screener.in", "https://www.screener.in/company/INFY/consolidated/", ""),
    "INFY"
  );
});

test("tradingview NSE symbol", () => {
  assert.equal(
    extractTicker("www.tradingview.com", "https://www.tradingview.com/chart/?symbol=NSE:TCS", ""),
    "TCS"
  );
});

test("tickertape stocks slug", () => {
  assert.equal(
    extractTicker("www.tickertape.in", "https://www.tickertape.in/stocks/reliance-industries-RELI", ""),
    "RELI"
  );
});

test("rejects junk symbols", () => {
  assert.equal(cleanup("<script>"), null);
  assert.equal(cleanup("hdfcbank"), "HDFCBANK");
});

test("no match returns null", () => {
  assert.equal(extractTicker("www.example.com", "https://www.example.com/", "Home"), null);
});
