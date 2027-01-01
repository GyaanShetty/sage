import test from "node:test";
import assert from "node:assert/strict";
import { ahead, chance, deck, MAX_INTERVAL_DAYS, memoryOf, schedule, type Row } from "@/core/retention/schedule";

const at = (day: number) => new Date(Date.UTC(2027, 0, 1 + day, 6));

test("a card that keeps being recalled is asked for less and less", () => {
  let c: Row = {}, day = 0; const gaps: number[] = [];
  for (let i = 0; i < 9; i++) { const n = schedule(c, 4, at(day)); gaps.push(n.dueInDays); c = n; day += n.dueInDays; }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] >= gaps[i - 1], gaps.join(" "));
  assert.ok(gaps[1] > gaps[0] && gaps[3] > 20, gaps.join(" "));
  assert.equal(gaps.at(-1), MAX_INTERVAL_DAYS, "and never put away for more than a year");
});

test("a better answer never brings it back sooner", () => {
  for (const c of [{}, { stability: 12, difficulty: 6, reps: 4, lapses: 1, last: at(-12).toISOString() }, { ease: 2.3, interval: 15, reps: 4, dueAt: at(0).toISOString() }] as Row[]) {
    const [again, hard, good, easy] = ahead(c, at(0));
    assert.ok(again <= hard && hard <= good && good <= easy, [again, hard, good, easy].join(" "));
    assert.ok(again >= 1, "never twice in a day");
  }
});

test("a lapse comes back soon, is counted, and does not throw the rest away", () => {
  const known: Row = { stability: 60, difficulty: 5, reps: 7, lapses: 0, last: at(-60).toISOString() }, miss = schedule(known, 1, at(0));
  assert.ok(miss.dueInDays <= 10 && miss.stability < 60); assert.equal(miss.lapses, 1); assert.ok(miss.difficulty > 5);
  const back = schedule(miss, 4, at(miss.dueInDays)), fresh = schedule(schedule({}, 1, at(0)), 4, at(1));
  assert.ok(back.dueInDays > fresh.dueInDays, "what was once known is quicker to get back than what never was");
});

test("a card from the old schedule keeps the ground it had won", () => {
  const old: Row = { ease: 2.5, interval: 40, reps: 6, dueAt: at(0).toISOString() }, m = memoryOf(old, at(0))!;
  assert.equal(m.stability, 40); assert.equal(m.last, at(-40).toISOString());
  assert.ok(Math.abs(chance(old, at(0))! - 0.9) < 0.005, "due is when nine in ten would be recalled");
  assert.ok(schedule(old, 4, at(0)).dueInDays > 40);
  assert.ok(memoryOf({ ...old, ease: 1.3 }, at(0))!.difficulty > memoryOf({ ...old, ease: 3 }, at(0))!.difficulty);
  assert.equal(memoryOf({ ease: 2.5, interval: 0, reps: 0, dueAt: at(0).toISOString() }, at(0)), null, "one never answered is new");
});

test("a damaged card is mended and never passed on", () => {
  for (const c of [{}, { ease: NaN, interval: NaN }, { stability: NaN, difficulty: 99, last: "nonsense" }, { stability: -4, reps: -1 }, { stability: 5, last: at(400).toISOString() }, { interval: 30, dueAt: "?" }] as Row[])
    for (const g of [NaN, -3, 0, 3, 4, 5, 99]) { const n = schedule(c, g, at(0)); assert.ok([n.stability, n.difficulty, n.dueInDays, n.reps, n.lapses].every(Number.isFinite)); assert.ok(n.dueInDays >= 1 && n.dueInDays <= MAX_INTERVAL_DAYS); assert.ok(n.difficulty >= 1 && n.difficulty <= 10); }
  assert.deepEqual(schedule({}, 99, at(0)), schedule({}, 5, at(0))); assert.deepEqual(schedule({}, NaN, at(0)), schedule({}, 0, at(0)));
});

test("the pile says what is known and what is coming", () => {
  const rows: Row[] = [{ dueAt: at(-1).toISOString() }, { stability: 10, difficulty: 5, reps: 3, last: at(0).toISOString(), dueAt: at(2).toISOString() }, { stability: 10, difficulty: 5, reps: 3, last: at(-10).toISOString(), dueAt: at(40).toISOString() }, { dueAt: "junk" }];
  const d = deck(rows, at(0));
  assert.deepEqual([d.total, d.due, d.fresh, d.week], [4, 2, 2, [2, 0, 1, 0, 0, 0, 0]]);
  assert.ok(Math.abs(d.known! - 0.95) < 0.01); assert.equal(deck([], at(0)).known, null);
});
