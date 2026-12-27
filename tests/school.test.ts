import { test } from "node:test";
import assert from "node:assert/strict";
import { cut, eye, HIDDEN, sayEye, SHOWN } from "@/core/school/blind";
import { dealt, LESSONS, UNITS } from "@/core/school/course";
import { TERMS } from "@/core/school/glossary";
import { GAPS, heldOf, progress, type Check } from "@/core/school/memory";
import { account, refuse, START, type Trade } from "@/core/school/practice";
import * as sums from "@/core/school/sums";
import { average, beta, read, returns, together, worstFall, type Candle } from "@/core/stocks/read";

const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);
const DAY = 86_400_000;

/* ── the course ──────────────────────────────────────────────────────── */

test("every lesson can be reached, read and answered", () => {
  const ids = LESSONS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(LESSONS.length >= 38);
  for (const l of LESSONS) {
    assert.ok(UNITS.some((u) => u.id === l.unit), l.id);
    assert.equal(l.ask.length, 3, l.id);
    assert.equal(!!l.bench, !!l.turn, `${l.id}: a bench needs something to do on it`);
    for (const q of l.ask) { assert.ok(q.ok >= 0 && q.ok < q.a.length, `${l.id}: ${q.q}`); assert.ok(q.why.length > 10); assert.equal(new Set(q.a).size, q.a.length); }
    // Nothing leans on a lesson that comes later, so there is always a way in.
    for (const a of l.after) assert.ok(ids.indexOf(a) >= 0 && ids.indexOf(a) < ids.indexOf(l.id), `${l.id} after ${a}`);
  }
  for (const u of UNITS) assert.ok(LESSONS.filter((l) => l.unit === u.id).length >= 4, u.id);
});

test("the right answer isn't always in the same place", () => {
  const all = LESSONS.flatMap((l) => l.ask);
  for (const seed of [0, 7, 20_449]) {
    const at = all.map((q) => { const d = dealt(q, seed); assert.deepEqual(d.map((o) => o.text).sort(), [...q.a].sort()); assert.equal(d.filter((o) => o.ok).length, 1); return d.findIndex((o) => o.ok); });
    for (const place of [0, 1]) { const share = at.filter((i) => i === place).length / all.length; assert.ok(share > 0.3 && share < 0.6, `${share} at ${place} with seed ${seed}`); }
  }
  assert.deepEqual(dealt(all[0], 3), dealt(all[0], 3));
});

test("the glossary points at lessons that exist, in order, once each", () => {
  const words = TERMS.map((t) => t.w);
  assert.equal(new Set(words).size, words.length);
  assert.deepEqual(words, [...words].sort((a, b) => { const k = (w: string) => w.toLowerCase().replace(/[&/]/g, ""); return k(a) < k(b) ? -1 : 1; }));
  for (const t of TERMS) if (t.see) assert.ok(LESSONS.some((l) => l.id === t.see), `${t.w} → ${t.see}`);
});

test("the course explains and never tips", () => {
  const text = LESSONS.flatMap((l) => l.say).join(" ");
  assert.doesNotMatch(text, /\b(?:buy|sell) (?:reliance|tcs|infosys|hdfc|itc|sbi)\b|we recommend|you should buy|must buy|target price/i);
});

/* ── the sums, against figures worked by hand ────────────────────────── */

test("what a trade costs, line by line", () => {
  const b = sums.charges("buy", 100_000);
  assert.deepEqual([b.stt, b.stamp, b.demat], [100, 15, 0]);
  near(b.exchange, 3.07); near(b.sebi, 0.1); near(b.gst, 0.57); near(b.total, 118.74);
  const s = sums.charges("sell", 100_000);
  assert.deepEqual([s.stt, s.stamp, s.demat], [100, 0, 15.34]);
  // The flat charge is what hurts a small sale: 0.8% of ₹2,000 on its own.
  assert.ok(sums.charges("sell", 2_000).total / 2_000 > 0.008);
  assert.equal(sums.charges("sell", 0).total, 0);
  assert.equal(sums.charges("buy", 100_000, true).stt, 0, "intraday pays it on the way out only");
});

test("the lesson's own claims come out of the same sums", () => {
  near(sums.monthly(5_000, 0.12, 10).end, 1_161_695, 2_000);
  near(sums.monthly(5_000, 0.12, 30).end / 1e7, 1.765, 0.01);
  near(sums.climbBack(0.5), 1); near(sums.climbBack(0.8), 4, 1e-9); near(sums.climbBack(0.1), 0.111, 0.001);
  near(sums.peThen(60, 1, 0.15, 5, 25).price / 60, 0.838, 0.001);
  near(sums.bondPrice(0.08, 0.09, 2), 98.24); near(sums.bondPrice(0.08, 0.09, 20), 90.87); near(sums.bondPrice(0.08, 0.08, 7), 100);
  assert.equal(sums.sized(200_000, 0.01, 400, 380).shares, 100);
  near(1 - sums.monthly(10_000, 0.105, 25).end / sums.monthly(10_000, 0.12, 25).end, 0.23, 0.02);
  const week = (sums.charges("buy", 200_000).total + sums.charges("sell", 200_000).total) / 200_000;
  assert.ok(week * 52 > 0.1, `${week * 52}`);
  near(sums.basketSwing(0.3, 1, 0.3), 0.3); assert.ok(sums.basketSwing(0.3, 10, 0.3) < 0.2);
});

test("a tight exit never buys more than the account holds", () => {
  const s = sums.sized(100_000, 0.02, 500, 499);
  assert.equal(s.shares, 200); assert.ok(s.cost <= 100_000);
  assert.equal(sums.sized(100_000, 0.02, 500, 500).shares, 0);
});

test("options pay at the end and rot on the way", () => {
  assert.equal(sums.payoff("call", "buy", 1000, 40, 1040), 0);
  assert.equal(sums.payoff("call", "buy", 1000, 40, 900), -40);
  assert.equal(sums.payoff("call", "sell", 1000, 40, 1500), -460);
  assert.equal(sums.payoff("put", "buy", 1000, 30, 900), 70);
  // The textbook case: S=100, K=100, one year, 20%, 5%.
  near(sums.optionValue("call", 100, 100, 365, 0.2, 0.05), 10.45, 0.01);
  near(sums.optionValue("put", 100, 100, 365, 0.2, 0.05), 5.57, 0.01);
  const at = (d: number) => sums.optionValue("call", 100, 100, d, 0.3);
  assert.ok(at(30) - at(20) < at(10) - at(0), "the last ten days cost more than the ten before");
  assert.equal(at(0), 0);
});

test("tax on a gain, either side of twelve months", () => {
  assert.equal(sums.gainsTax(200_000, 11).tax, 41_600);
  assert.equal(sums.gainsTax(200_000, 13).tax, 9_750);
  assert.equal(sums.gainsTax(100_000, 13).tax, 0);
  assert.equal(sums.gainsTax(-50_000, 5).tax, 0);
  assert.equal(sums.gainsTax(200_000, 12).kind, "short", "twelve months exactly is not longer than twelve");
});

test("a business worth more forever than its owner asks for has no answer", () => {
  assert.equal(sums.worthOf(100, 0.1, 10, 0.12, 0.12), null);
  const a = sums.worthOf(100, 0.1, 10, 0.04, 0.12)!, b = sums.worthOf(100, 0.1, 10, 0.06, 0.12)!;
  assert.ok(a.far > a.near); assert.ok(b.total / a.total > 1.15, "two points of long-run growth moves it a lot");
});

test("a big order climbs the queue", () => {
  const q = [{ price: 100, qty: 10 }, { price: 101, qty: 10 }, { price: 105, qty: 5 }];
  assert.equal(sums.fill(q, 10).average, 100);
  const f = sums.fill(q, 15);
  assert.equal(f.worst, 101); near(f.average, 100.333);
  assert.equal(sums.fill(q, 99).got, 25, "there is only so much in the queue");
});

/* ── what is still remembered ────────────────────────────────────────── */

const check = (lesson: string, right: number, day: number): Check => ({ lesson, right, of: 3, at: new Date(Date.UTC(2026, 0, 1 + day, 6)).toISOString() });
const onDay = (day: number) => Date.UTC(2026, 0, 1 + day, 6);

test("each pass pushes the next look further out, and a miss brings it back", () => {
  let h = heldOf([check("pe", 3, 0)], onDay(0)).get("pe")!;
  assert.equal(h.held, 1); assert.equal(Date.parse(h.due) - Date.parse(h.last), GAPS[0] * DAY);
  h = heldOf([check("pe", 3, 0), check("pe", 2, 1), check("pe", 3, 4)], onDay(4)).get("pe")!;
  assert.equal(h.streak, 3); assert.equal(Date.parse(h.due) - Date.parse(h.last), GAPS[2] * DAY);
  near(heldOf([check("pe", 3, 0), check("pe", 2, 1), check("pe", 3, 4)], onDay(11)).get("pe")!.held, 0.6);
  h = heldOf([check("pe", 3, 0), check("pe", 1, 1)], onDay(1)).get("pe")!;
  assert.equal(h.passed, false); assert.equal(h.streak, 0);
});

test("passing it five times in an afternoon is one pass", () => {
  const same = [0, 1, 2, 3, 4].map((m) => ({ ...check("pe", 3, 0), at: new Date(onDay(0) + m * 60_000).toISOString() }));
  assert.equal(heldOf(same, onDay(0)).get("pe")!.streak, 1);
});

test("what is slipping comes before what is new, and new follows its groundwork", () => {
  assert.equal(progress(new Map(), [], onDay(0)).next?.id, "share");
  const one = [check("share", 3, 0)];
  assert.equal(progress(heldOf(one, onDay(0)), one, onDay(0)).next?.id, "price");
  const p = progress(heldOf(one, onDay(3)), one, onDay(3));
  assert.equal(p.next?.id, "share"); assert.equal(p.due.length, 1);
  const run = [check("share", 3, 0), check("price", 3, 1), check("order", 3, 2)];
  assert.equal(progress(heldOf(run, onDay(2)), run, onDay(2)).days, 3);
  assert.equal(progress(heldOf(run, onDay(3)), run, onDay(3)).days, 3, "today isn't over");
  assert.equal(progress(heldOf(run, onDay(5)), run, onDay(5)).days, 0);
});

/* ── pretend money ───────────────────────────────────────────────────── */

const deal = (side: "buy" | "sell", qty: number, price: number, day: number, symbol = "INFY"): Trade => ({ id: String(day), side, symbol, qty, price, why: "a reason", nifty: 25_000, at: new Date(onDay(day)).toISOString() });

test("the practice account adds up, charges included", () => {
  const a = account([deal("buy", 100, 1000, 0)], new Map([["INFY", 1100]]), 26_000);
  near(a.cash, START - 100_000 - sums.charges("buy", 100_000).total);
  near(a.value, a.cash + 110_000); assert.equal(a.spots[0].qty, 100); near(a.niftyPct!, 4);
  near(a.gain, 10_000 - sums.charges("buy", 100_000).total);
  const b = account([deal("buy", 100, 1000, 0), deal("sell", 40, 1200, 30)], new Map([["INFY", 1100]]), null);
  assert.equal(b.spots[0].qty, 60); assert.equal(b.closed.length, 1); assert.equal(b.closed[0].days, 30);
  near(b.value, b.cash + 66_000); assert.equal(b.niftyPct, null);
  // Whatever happened in between, money in less money out is the gain.
  const c = account([deal("buy", 100, 1000, 0), deal("sell", 100, 1000, 1)], new Map(), null);
  near(c.gain, -c.charges); assert.equal(c.spots.length, 0);
});

test("a share with no price today keeps what it cost rather than vanishing", () => {
  const a = account([deal("buy", 10, 1000, 0)], new Map(), null);
  near(a.gain, 0); assert.equal(a.spots[0].price, null);
});

test("no reason, no trade; and nothing bought with money that isn't there", () => {
  const a = account([deal("buy", 10, 1000, 0)], new Map([["INFY", 1000]]), null);
  const t = { side: "buy" as const, symbol: "TCS", qty: 10, price: 3000, why: "cash flow beats its profit" };
  assert.equal(refuse(t, a), null);
  assert.match(refuse({ ...t, why: "idk" }, a)!, /why/);
  assert.match(refuse({ ...t, qty: 1000 }, a)!, /costs/);
  assert.match(refuse({ ...t, qty: 1.5 }, a)!, /Whole/);
  assert.match(refuse({ ...t, side: "sell" }, a)!, /don't hold/);
  assert.match(refuse({ ...t, side: "sell", symbol: "INFY", qty: 11 }, a)!, /hold 10/);
});

/* ── charts ──────────────────────────────────────────────────────────── */

const line = (closes: number[], from = Date.UTC(2021, 0, 1, 4)): Candle[] => closes.map((c, i) => ({ t: from + i * DAY, o: c, h: c * 1.01, l: c * 0.99, c, v: 1000 }));

test("a blind chart gives away neither the level nor the ending", () => {
  const c = line(Array.from({ length: 400 }, (_, i) => 2000 + i * 5)), b = cut("X", c, 0.5)!;
  assert.equal(b.shown.length, SHOWN); assert.equal(b.hidden.length, HIDDEN); assert.equal(b.shown[0].c, 100);
  assert.ok(b.move > 0); assert.equal(cut("X", c.slice(0, 50), 0), null);
  for (const at of [0, 0.999, 1]) assert.equal(cut("X", c, at)!.hidden.length, HIDDEN);
});

test("an eye is judged on how sure it was as well as how often it was right", () => {
  const g = (up: boolean, sure: number, move: number) => ({ symbol: "X", from: "2024-01-01", up, sure, move, at: "" });
  assert.equal(eye([]), null);
  near(eye([g(true, 0.5, 3), g(true, 0.5, -3)])!.score, 0.25, 1e-9);
  const cocky = eye(Array.from({ length: 40 }, (_, i) => g(true, 0.9, i % 2 ? 1 : -1)))!;
  assert.ok(cocky.score > 0.25); assert.match(sayEye(cocky), /More certain/);
  assert.match(sayEye(eye([g(true, 0.9, 1)])!), /Too few/);
  assert.equal(cocky.bands.reduce((a, b) => a + b.n, 0), 40);
});

test("a price history is read the way you would read it", () => {
  assert.deepEqual(average(line([1, 2, 3, 4]), 2), [null, 1.5, 2.5, 3.5]);
  const f = worstFall(line([100, 120, 60, 90, 130]))!;
  assert.equal(f.pct, -50); assert.ok(f.back);
  assert.equal(worstFall(line([100, 90]))!.back, null); assert.equal(worstFall(line([1, 2, 3])), null);
  const doubled = line(Array.from({ length: 1827 }, (_, i) => 100 * 2 ** (i / 1826)));
  const five = returns(doubled).find((r) => r.label === "5 years")!;
  near(five.pct, (2 ** (1 / 5) - 1) * 100, 0.1); assert.ok(five.yearly);
  assert.equal(returns(line([1, 2, 3])).length, 0, "three days say nothing about a month");
});

test("beta is one against itself and doubles when the moves do", () => {
  const m = line(Array.from({ length: 200 }, (_, i) => 100 + Math.sin(i) * 3));
  near(beta(m, m)!.beta, 1, 1e-9);
  const twice = line(m.reduce<number[]>((a, x, i) => [...a, i ? a[i - 1] * (1 + 2 * (x.c / m[i - 1].c - 1)) : 100], []));
  near(beta(twice, m)!.beta, 2, 1e-6); near(beta(twice, m)!.link, 1, 1e-6);
  assert.equal(beta(m.slice(0, 20), m), null);
  const r = read(m, m)!; assert.ok(r.place >= 0 && r.place <= 1);
});

test("two histories are compared from the first day both have", () => {
  const a = line([10, 20, 30, 40]), b = line([5, 10], Date.UTC(2021, 0, 3, 4));
  const t = together([{ symbol: "A", c: a }, { symbol: "B", c: b }]);
  assert.deepEqual(t.map((s) => s.points.length), [2, 2]);
  assert.equal(t[0].points[0].v, 100); assert.equal(t[1].points[1].v, 200);
});
