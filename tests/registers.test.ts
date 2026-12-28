import { test } from "node:test";
import assert from "node:assert/strict";
import { book, standing } from "@/core/portfolio/book";
import { addMonths, dueOf, instalments, KINDS, monthsBetween, NO_MARKS, outstanding, perMonth, register, sayDays, tidy, worth, worthSaying, type Item } from "@/core/assets";
import { card, notesSince, rank, repoName, trading, uptime, type Move, type Product, type Work } from "@/core/products";

const near = (a: number, b: number, by = 1) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);
const T = "2026-12-27", NOW = Date.parse(`${T}T06:00:00Z`), d = (s: string) => Date.parse(`${s}T00:00:00Z`);
const item = (x: Partial<Item> & { kind: string }): Item => ({ id: x.kind, name: x.kind, asOf: T, ...x });

/* ── assets ──────────────────────────────────────────────────────────── */

test("months are counted the way a calendar counts them", () => {
  assert.equal(monthsBetween(d("2026-01-31"), d("2026-02-28")), 0);
  assert.equal(monthsBetween(d("2026-01-15"), d("2026-12-15")), 11);
  assert.equal(new Date(addMonths(d("2026-01-31"), 1)).toISOString().slice(0, 10), "2026-02-28");
  assert.equal(new Date(addMonths(d("2026-11-30"), 3)).toISOString().slice(0, 10), "2027-02-28");
});

test("a deposit grows until it matures and then stops", () => {
  const fd = item({ kind: "fd", value: 100_000, rate: 7, from: "2025-12-27", to: "2026-12-27" });
  near(worth(fd, NO_MARKS, d(T)).now, 107_186, 30);
  near(worth(fd, NO_MARKS, d("2030-01-01")).now, worth(fd, NO_MARKS, d(T)).now, 1);
  const rd = item({ kind: "rd", monthly: 1000, rate: 7, from: "2026-01-01", to: "2027-01-01" });
  const w = worth(rd, NO_MARKS, d(T));
  assert.equal(w.cost, 12_000); assert.ok(w.now > 12_300 && w.now < 12_600, `${w.now}`);
});

test("a loan runs down to nothing on the instalment it should", () => {
  // ₹10 lakh at 9% over 60 months is ₹20,758.
  near(outstanding(1_000_000, 9, 20_758.36, 60), 0, 5);
  assert.equal(instalments(1_000_000, 9, 20_758.36), 60);
  assert.equal(instalments(1_000_000, 12, 9_000), null, "an EMI under the interest never ends");
  const loan = item({ kind: "loan", value: 1_000_000, rate: 9, monthly: 20_758.36, from: "2026-01-05" });
  const w = worth(loan, NO_MARKS, NOW);
  assert.ok(w.now < -820_000 && w.now > -850_000, `${w.now}`); assert.match(w.how, /48 instalments left/);
  assert.equal(perMonth(item({ ...loan, from: "2015-01-05" }), NOW), 0, "a finished loan takes nothing");
});

test("things lose value, never quite all of it", () => {
  const phone = item({ kind: "device", cost: 80_000, from: "2024-12-27", rate: 25 });
  near(worth(phone, NO_MARKS, NOW).now, 45_000, 60);
  near(worth(item({ ...phone, from: "2000-01-01" }), NO_MARKS, NOW).now, 4_000);
});

test("a live price is used when there is one and admitted when there isn't", () => {
  const gold = item({ kind: "gold", qty: 10, purity: 22, cost: 50_000 });
  near(worth(gold, { goldGram: 12_000, nav: new Map() }, NOW).now, 110_000);
  assert.match(worth(gold, NO_MARKS, NOW).how, /No gold price/);
  const fund = item({ kind: "fund", code: "1", qty: 100, cost: 5_000 });
  near(worth(fund, { goldGram: null, nav: new Map([["1", { nav: 95.5, on: "24-12-2026", name: "" }]]) }, NOW).now, 9_550);
  assert.equal(worth(fund, NO_MARKS, NOW).now, 5_000);
});

test("dates come round by themselves, and the ones that matter stay when missed", () => {
  const sub = dueOf(item({ kind: "sub", monthly: 649, every: 1, to: "2026-03-30" }), T);
  assert.equal(sub[0].on, "2026-12-30"); assert.equal(sub[0].days, 3);
  const ins = dueOf(item({ kind: "insurance", cover: 1e6, monthly: 9000, every: 12, to: "2026-12-20" }), T);
  assert.equal(ins[0].days, -7); assert.ok(ins[0].late);
  assert.equal(dueOf(item({ kind: "device", cost: 1, from: "2024-01-01", to: "2025-01-01", every: 0 }), T).length, 0, "an old warranty is history");
  const car = dueOf(item({ kind: "vehicle", cost: 9e5, from: "2024-01-01", every: 6, served: "2026-07-01" }), T);
  assert.equal(car[0].what, "service due"); assert.equal(car[0].on, "2027-01-01");
  const c = dueOf(item({ kind: "card", value: 5000, day: 31 }), "2027-02-10");
  assert.equal(c[0].on, "2027-02-28", "a bill due on the 31st falls on the last day of February");
  assert.equal(dueOf(item({ kind: "card", value: 5000, day: 5 }), T)[0].on, "2027-01-05");
  assert.equal(dueOf(item({ kind: "card", value: 0, day: 5 }), T).length, 0);
});

test("small regular charges are not worth a notification", () => {
  const due = (what: string, days: number, amount?: number) => worthSaying({ item: "", name: "", what, on: T, days, late: days < 0, amount });
  assert.ok(!due("charges", 1, 199)); assert.ok(due("charges", 1, 4999)); assert.ok(!due("EMI", 9, 20_000)); assert.ok(due("renews", 14)); assert.ok(!due("matures", 40)); assert.ok(due("renews", -3));
  assert.deepEqual([0, 1, 5, -1, -3, 90].map(sayDays), ["today", "tomorrow", "in 5 days", "yesterday", "3 days ago", "in 3 months"]);
});

test("the register adds up, shares included and cover left out", () => {
  const r = register([
    item({ kind: "bank", value: 200_000 }), item({ kind: "property", value: 5_000_000 }), item({ kind: "card", value: 30_000, day: 3 }),
    item({ kind: "insurance", cover: 10_000_000, monthly: 12_000, every: 12, to: "2027-06-01" }), item({ kind: "sub", monthly: 600, every: 1, to: "2027-01-02" }),
  ], { now: 300_000, cost: 250_000, count: 4 }, NO_MARKS, T, NOW);
  assert.equal(r.own, 5_500_000); assert.equal(r.owed, 30_000); assert.equal(r.net, 5_470_000);
  assert.equal(r.monthly, 1_600); assert.equal(r.cover, 10_000_000);
  assert.deepEqual(r.due.map((x) => x.name), ["sub", "card", "insurance"]);
});

test("a price that doesn't arrive takes nothing off what you're worth", () => {
  const h = (symbol: string, qty: number, avgCost: number) => ({ id: symbol, kind: "stock" as const, symbol, qty, avgCost }) as Parameters<typeof book>[0][number];
  const held = [h("TCS.NS", 10, 3000), h("INFY.NS", 20, 1500)], mark = { price: 3300, changePct: 0, currency: "INR" };
  assert.deepEqual(standing(book(held, new Map([["stock:TCS.NS", mark]]), { INR: 1 })), { now: 63_000, cost: 60_000, count: 2, atCost: 1, missing: 0 });
  assert.equal(standing(book(held, new Map(), { INR: 1 })).now, 60_000);
  const usd = standing(book([h("AAPL", 2, 200)], new Map(), {}));
  assert.deepEqual([usd.now, usd.atCost, usd.missing], [0, 0, 1], "no rate either, so it says what it left out");
});

test("a form is read kindly and refused plainly", () => {
  const ok = tidy({ kind: "fd", name: " SBI ", value: "₹1,00,000", rate: "7.1%", from: "2026-01-01", to: "2027-01-01", junk: 1 }, T);
  assert.deepEqual(ok, { kind: "fd", name: "SBI", asOf: T, value: 100_000, rate: 7.1, from: "2026-01-01", to: "2027-01-01" });
  assert.match(tidy({ kind: "fd", name: "x", value: 1, rate: 7, from: "2027-01-01", to: "2026-01-01" }, T) as string, /before/);
  assert.match(tidy({ kind: "bank", name: "x" }, T) as string, /^Balance: fill that in/);
  assert.match(tidy({ kind: "bank", name: "x", value: "lots" }, T) as string, /isn't a number/);
  assert.match(tidy({ kind: "card", name: "x", value: 1, day: 40 }, T) as string, /between 1 and 31/);
  assert.match(tidy({ kind: "spaceship", name: "x" }, T) as string, /what kind/);
  assert.equal((tidy({ kind: "vehicle", name: "x", cost: 1, from: "2026-01-01" }, T) as { every: number }).every, 6);
  assert.equal(new Set(KINDS.map((k) => k.id)).size, KINDS.length);
});

/* ── products ────────────────────────────────────────────────────────── */

const P: Product = { id: "p", name: "Mug", sort: "goods", stage: "live", price: 400, cost: 150, reorder: 5, at: "2026-01-01T00:00:00Z" };
const mv = (reason: Move["reason"], qty: number, ago = 1, price?: number): Move => ({ id: `${reason}${qty}${ago}`, product: "p", reason, qty, price, at: new Date(NOW - ago * 86_400_000).toISOString() });

test("stock is what came in less what went out", () => {
  const t = trading(P, [mv("restock", 50, 40), mv("sale", -30, 10), mv("return", 2, 5), mv("sale", -10, 60, 300)], NOW);
  assert.equal(t.stock, 12); assert.equal(t.sold, 38); assert.equal(t.revenue, 30 * 400 + 10 * 300 - 2 * 400);
  assert.equal(t.sold30, 28); assert.equal(t.daysLeft, 12); assert.equal(t.margin, 62.5); assert.equal(t.days.length, 30);
  assert.equal(trading({ ...P, sort: "app" }, [mv("sale", -3)], NOW).stock, null, "an app doesn't run out");
});

test("a card says what is wrong with it, worst first", () => {
  const w = (over: Partial<Work>): Work => ({ id: "w", product: "p", what: "issue", title: "x", lane: "now", gain: 2, effort: 2, at: "2026-12-01T00:00:00Z", ...over });
  const flags = (moves: Move[], pings = [] as { at: string; up: boolean; ms: number; status: number }[], work: Work[] = []) => card(P, work, moves, pings, null, NOW).flags.map((f) => f.text);
  assert.deepEqual(flags([mv("restock", 4)]), ["4 left, time to reorder"]);
  assert.deepEqual(flags([mv("restock", 3), mv("sale", -3)]), ["Out of stock"]);
  assert.match(flags([mv("sale", -3)])[0], /3 more sold/);
  assert.deepEqual(flags([mv("restock", 90)], [{ at: "", up: false, ms: 1, status: 500 }], [w({}), w({ id: "2", lane: "done" })]), ["Not answering", "1 open issue"]);
  const c = card(P, [w({ id: "a", what: "release", done: "2026-09-01T00:00:00Z" }), w({ id: "b" })], [mv("restock", 90)], [], null, NOW);
  assert.ok(c.flags.some((f) => /Nothing shipped in 117 days/.test(f.text)), JSON.stringify(c.flags));
});

test("the list is ordered by what you get for the work", () => {
  const w = (id: string, gain: number, effort: number): Work => ({ id, product: "p", what: "idea", title: id, lane: "next", gain, effort, at: `2026-01-0${id.length}T00:00:00Z` });
  assert.deepEqual([w("big", 3, 3), w("easy", 3, 1), w("meh", 1, 3), w("same1", 1, 1)].sort(rank).map((x) => x.id), ["easy", "big", "same1", "meh"]);
});

test("down since is when it went down", () => {
  const p = (h: number, up: boolean) => ({ at: `2026-12-27T0${h}:00:00Z`, up, ms: 100 * h, status: up ? 200 : 0 });
  assert.equal(uptime([]), null);
  const u = uptime([p(1, true), p(2, true), p(3, false), p(4, false)])!;
  assert.equal(u.up, false); assert.equal(u.since, "2026-12-27T03:00:00Z"); assert.equal(u.share, 50);
});

test("release notes are what was finished since the last one", () => {
  const w = (title: string, what: Work["what"], done: string | undefined): Work => ({ id: title, product: "p", what, title, lane: done ? "done" : "now", gain: 1, effort: 1, at: "2026-01-01", done });
  const n = notesSince([w("Dark mode", "idea", "2026-12-20"), w("Login loop", "issue", "2026-12-21"), w("Old", "idea", "2026-11-01"), w("Not yet", "idea", undefined)], "2026-12-01");
  assert.equal(n, "New\n- Dark mode\n\nFixed\n- Login loop");
});

test("a repository is recognised however it is pasted", () => {
  for (const s of ["owner/thing", "https://github.com/owner/thing", "github.com/owner/thing.git", "https://www.github.com/owner/thing/"]) assert.equal(repoName(s), "owner/thing", s);
  for (const s of ["thing", "https://example.com/a/b/c", "owner/..", "a b/c"]) assert.equal(repoName(s), null, s);
});
