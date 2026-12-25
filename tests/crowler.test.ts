import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { bareSymbol, isSymbol, sayBreadth, toBreadth, toCard, toHeadline, toMover, toTicker } from "@/core/crowler";
import { crowlerExpected, crowlerToken, crowlerUrl } from "@/core/crowler/client";

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

test("the crawler is looked for on this machine, unless this machine is a data centre", () => {
  assert.equal(crowlerUrl(env({})), "http://127.0.0.1:8787");
  assert.equal(crowlerUrl(env({ VERCEL: "1" })), null);
  assert.equal(crowlerUrl(env({ VERCEL: "1", CROWLER_URL: " https://crowler.example.com/ " })), "https://crowler.example.com");
});

const LIVE = { VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "sage.example.com", CRON_SECRET: "example" };

test("the live site asks its own crawler; a preview knows it cannot", () => {
  assert.equal(crowlerUrl(env(LIVE)), "https://sage.example.com/api/nse");
  assert.equal(crowlerUrl(env({ ...LIVE, VERCEL_ENV: "preview" })), null);
  assert.equal(crowlerUrl(env({ ...LIVE, CRON_SECRET: "" })), null, "with no secret it would refuse every question");
  assert.ok(crowlerExpected(env(LIVE)));
  assert.ok(!crowlerExpected(env({})), "nobody home on a laptop is not a fault");
});

test("both ends of the crawler work out the same token, and only for each other", () => {
  // services/crowler/core/tests/test_hosted.py holds the crawler to this value.
  assert.equal(crowlerToken(env(LIVE)), "9e3a65eefa11cdc9d2eec52dfe5d50cd87623b70e0dc13d242c89e9ae428eb85");
  assert.equal(crowlerToken(env({ ...LIVE, CROWLER_URL: "https://elsewhere.example.com" })), null);
  assert.equal(crowlerToken(env({ ...LIVE, CROWLER_URL: "https://elsewhere.example.com", CROWLER_TOKEN: "t" })), "t");
  assert.equal(crowlerToken(env({ CRON_SECRET: "example" })), null);
});

test("the sign-in page does not stand between SAGE and its crawler", () => {
  const src = fs.readFileSync("middleware.ts", "utf8");
  assert.equal(src.match(/startsWith\("\/api\/nse\/"\)/g)?.length, 2, "let past the origin check and the password");
});

test("one company, however its symbol was written down", () => {
  for (const s of ["RELIANCE", "reliance.bse", "NSE:RELIANCE", "RELIANCE.NS", " Reliance.BO "]) assert.equal(bareSymbol(s), "RELIANCE");
  assert.ok(isSymbol("M&M") && isSymbol("BAJAJ-AUTO") && isSymbol("3MINDIA"));
  for (const s of ["", "../holdings", "INFY?x=1", "A B", "&X"]) assert.ok(!isSymbol(s), s);
});

test("the demo portfolio the crawler ships with is never passed off as his", () => {
  const t = toTicker({
    symbol: "INFY", what_this_is: "INFY is a listed security (sector: IT).", held: true,
    fit: "You hold 40 shares of INFY, 22% of your portfolio.", price: { open: 100, close: 90, date: "2026-12-24" }, news: [], learn: [],
  }, null);
  assert.equal(t.held, null);
  assert.equal(t.sector, "IT");
  assert.equal(t.changePct, -10);
  assert.doesNotMatch(JSON.stringify(t), /40 shares|your portfolio/);
});

test("a headline whose link is not a web page is dropped", () => {
  assert.equal(toHeadline({ title: "x", url: "javascript:alert(1)" }), null);
  assert.equal(toHeadline({ title: " ", url: "https://a.example" }), null);
  const h = toHeadline({ title: "Nifty ends flat", url: "https://a.example/1", source: "Mint", summary: "<p>Up &amp; down</p>" })!;
  assert.doesNotMatch(h.summary, /</);
});

test("prices missing a side are left out rather than shown as zero", () => {
  assert.equal(toMover({ symbol: "A", open: 0, close: 5 }, new Set()), null);
  assert.equal(toMover({ symbol: "A", open: 5, close: null }, new Set()), null);
  const m = toMover({ symbol: "TCS", open: 100, close: 103 }, new Set(["TCS"]))!;
  assert.equal(m.changePct, 3);
  assert.equal(m.held, true);
});

test("breadth is said in words, and an empty store is not an even day", () => {
  assert.equal(toBreadth({ date: null, total: 0 }), null);
  const b = (up: number, down: number) => toBreadth({ date: "2026-12-24", total: up + down, advancers: up, decliners: down })!;
  assert.match(sayBreadth(b(1017, 1881)), /^More fell than rose: 1,017 up, 1,881 down/);
  assert.match(sayBreadth(b(1500, 900)), /^More rose/);
  assert.match(sayBreadth(b(1000, 1050)), /^Evenly split/);
});

test("a card with a status SAGE does not know is a new card", () => {
  const c = toCard({ slug: "pe", title: "P/E", body_md: "x", quiz: [{ q: "?", options: ["a", "b"], answer_idx: 1 }], status: "odd" });
  assert.equal(c.status, "new");
  assert.deepEqual(c.quiz[0], { q: "?", options: ["a", "b"], answer: 1 });
});

test("the browser asks named questions and cannot pass a path through", () => {
  const route = fs.readFileSync("app/api/crowler/route.ts", "utf8");
  assert.doesNotMatch(route, /fetch\(/, "all asking happens in core/crowler/client.ts");
  // Reads and marks only. The service can also write a journal and link a broker.
  const client = fs.readFileSync("core/crowler/client.ts", "utf8");
  const asked = [...client.matchAll(/ask\(["`](\/[a-z]+(?:\/[a-z]+)?)/g)].map((m) => m[1]);
  const allowed = ["/market/pulse", "/markets/movers", "/news", "/sources", "/quote", "/tickers/search", "/ticker", "/market/refresh", "/learn/cards", "/learn/grade", "/digest"];
  assert.ok(asked.length >= 10);
  for (const a of asked) assert.ok(allowed.includes(a), `${a} is not on the list`);
});
