import { test } from "node:test";
import assert from "node:assert/strict";
import { assess as habit, type HabitState } from "@/core/habits";
import { AREAS, areaOf, habitDays, habitWeeks, healthDays, minuteDays, minuteWeeks, moneyDays, noticed, readPlace, share, spanOf, spread, todoDays, weekShares, type AreaId, type Days } from "@/core/life";
import { assess, byNeed, inHand, tidy, untilBirthday, type Mark, type Thing } from "@/core/upkeep";
import { readCommand } from "@/lib/command";
import { PAGES } from "@/features/shell/components/pages";
import { NEVER_PRUNE } from "@/core/ops/retention";

const T = "2026-12-28", span = spanOf(T);

test("a year is 52 whole weeks and ends today", () => {
  assert.equal(span.length, 364);
  assert.equal(span[363], T);
  assert.equal(new Set(span).size, 364);
});

test("a day with nothing written down is empty, not a nought", () => {
  assert.equal(share(undefined), null);
  assert.deepEqual(weekShares(new Map(), span), Array(52).fill(null));
  const goals = { steps: 8000, sleepHours: 8, waterMl: 2500 };
  const d = healthDays([{ day: T, steps: 0, sleepHours: null, waterMl: null }, { day: "2026-12-27", steps: 4000, sleepHours: 8, waterMl: null }], [], goals);
  assert.equal(d.has(T), false, "a watch that sent nothing is not a day of no steps");
  assert.equal(share(d.get("2026-12-27")), 0.75);
  assert.equal(share(healthDays([{ day: T, steps: 40_000, sleepHours: null, waterMl: null }], [], goals).get(T)), 1, "more than the goal is still all of it");
});

test("a late task costs the day it was due and counts on the day it was done", () => {
  const d = todoDays([
    { id: "a", done: true, due: "2026-12-20" }, { id: "b", done: true, due: "2026-12-20" }, { id: "c", done: false, due: "2026-12-20" },
    { id: "d", done: true, due: null }, { id: "e", done: true, due: null }, { id: "f", done: false, due: "2027-01-05" },
  ], new Map([["a", "2026-12-22"], ["d", "2026-12-21"], ["gone", "2026-12-21"]]), T);
  assert.deepEqual(d.get("2026-12-20"), [1, 3]);
  assert.deepEqual(d.get("2026-12-22"), [1, 1]);
  assert.deepEqual(d.get("2026-12-21"), [2, 2], "a deleted task was still done");
  assert.equal(d.has("2027-01-05"), false, "what isn't due yet isn't late");
});

test("spending is held to the month's budget, and rent isn't a bad day", () => {
  const cap = (m: string) => (m === "2026-12" ? 30_400 : null);
  const d = moneyDays([{ day: "2026-12-01", amount: 20_000, recurring: true }, { day: "2026-12-02", amount: 500 }, { day: "2026-12-02", amount: 400 }, { day: "2026-12-03", amount: 4000 }, { day: "2026-11-03", amount: 40 }], cap);
  assert.equal(d.has("2026-12-01"), false);
  assert.equal(share(d.get("2026-12-02")), 1);
  assert.equal(share(d.get("2026-12-03")), 0.25);
  assert.equal(d.has("2026-11-03"), false, "no budget that month, so nothing to be held to");
});

test("one good evening is not a good week", () => {
  const m = new Map([[T, 60]]);
  assert.equal(share(minuteDays(m, 420).get(T)), 1);
  assert.equal(minuteWeeks(m, 420, span)[51], 60 / 420);
  assert.equal(minuteWeeks(m, 420, span)[50], null);
});

const h = (perWeek: number, days: string[], createdAt = "2026-12-01"): HabitState => habit({ id: `h${perWeek}`, name: "x", perWeek, createdAt }, days.map((day) => ({ habitId: `h${perWeek}`, day })), T);
test("a habit is judged by what it promised", () => {
  const thrice = h(3, ["2026-12-23", "2026-12-25", T]);
  assert.equal(habitWeeks([thrice], span)[51], 1, "three of three, on any three days");
  assert.equal(habitDays([thrice], span).has("2026-12-24"), false, "a day off is not a miss");
  const daily = h(7, [T]);
  assert.equal(habitWeeks([daily], span)[51], 1 / 7);
  assert.equal(habitWeeks([daily], span)[40], null, "it had not been started yet");
  assert.equal(habitWeeks([h(7, [T], T)], span)[51], 1, "started today, done today");
});

const p = (t: Partial<Thing>): Thing => ({ id: "p", name: "Priya", every: 14, at: "2026-12-01", ...t });
const on = (...days: string[]): Mark[] => days.map((day) => ({ thing: "p", day }));
test("what comes round is counted from the last time it happened", () => {
  const s = assess(p({}), on("2026-12-10", "2026-12-03", "2026-12-10"), T);
  assert.deepEqual([s.last, s.next, s.left, s.days.length], ["2026-12-10", "2026-12-24", -4, 2]);
  assert.equal(assess(p({ at: T }), [], T).left, 0, "never spoken to is due now");
  assert.equal(assess(p({ every: 0 }), [], T).left, null, "no rhythm, no nagging");
  const once = p({ every: 0, due: "2026-12-30" });
  assert.equal(assess(once, [], T).left, 2);
  assert.equal(assess(once, on(T), T).over, true);
  assert.deepEqual([assess(once, on(T), T), s, assess(p({ id: "q", at: T }), [], T)].sort(byNeed).map((x) => x.left), [-4, 0, null]);
});

test("a day is in hand while nothing on it has lapsed", () => {
  const s = [assess(p({}), on("2026-12-03"), T)];
  assert.equal(inHand(s, "2026-11-30"), null, "before anybody was written down");
  assert.deepEqual(inHand(s, "2026-12-17"), [1, 1]);
  assert.deepEqual(inHand(s, "2026-12-18"), [0, 1]);
  const job = [assess(p({ every: 0, due: "2026-12-10" }), on("2026-12-12"), T)];
  assert.deepEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"].map((d) => inHand(job, d)), [null, [0, 1], [1, 1], null]);
});

test("birthdays come round, leap ones too", () => {
  assert.equal(untilBirthday("12-28", T), 0);
  assert.equal(untilBirthday("12-27", T), 364);
  assert.equal(untilBirthday("02-29", T), 62);
  assert.equal(untilBirthday("nope", T), null);
});

test("what is typed is checked before it is kept", () => {
  assert.equal(tidy("people", { name: " " }, T), "Who is it?");
  assert.equal(tidy("house", { name: "x", every: 0, due: "2026-02-31" }, T), "That date doesn't exist.");
  assert.equal(tidy("house", { name: "x", every: -3 }, T), "How often isn't a number of days.");
  const a = tidy("people", { name: "Priya", every: 14, birthday: "2024-02-29", due: T }, T);
  assert.ok(typeof a !== "string");
  assert.deepEqual([a.birthday, a.due], ["02-29", undefined]);
  const b = tidy("house", { name: "Filter", every: 30, due: T, birthday: "01-01" }, T);
  assert.ok(typeof b !== "string");
  assert.deepEqual([b.due, b.birthday], [undefined, undefined]);
});

test("minutes land in the hours they were spent in", () => {
  const row = Array<number>(24).fill(0);
  spread(row, 9 * 60 + 40, 50);
  spread(row, 23 * 60 + 30, 90);
  assert.deepEqual([row[9], row[10], row[23], row.reduce((a, b) => a + b)], [20, 30, 30, 80]);
  spread(row, 9 * 60, 60);
  assert.equal(row[9], 60, "an hour holds an hour");
});

test("it only notices what there are enough days to say", () => {
  const none = Object.fromEntries(AREAS.map((a) => [a.id, Array(364).fill(null)])) as Record<AreaId, (number | null)[]>;
  const weeks = Object.fromEntries(AREAS.map((a) => [a.id, Array(52).fill(null)])) as Record<AreaId, (number | null)[]>;
  assert.equal(noticed(none, weeks), null);
  const few = { ...none, health: none.health.map((_, i) => (i < 10 ? i % 2 : null)), work: none.work.map((_, i) => (i < 10 ? i % 2 : null)) };
  assert.equal(noticed(few, weeks), null);
  const many = { ...none, health: none.health.map((_, i) => (i < 40 ? i % 2 : null)), work: none.work.map((_, i) => (i < 40 ? (i % 2 ? 0.8 : 0.4) : null)) };
  assert.match(noticed(many, weeks)!, /over 40 days/);
  assert.equal(noticed(none, { ...weeks, work: [...Array(50).fill(null), 0.4, 0.9] }), "Work is up from 40% last week to 90%.");
});

test("the diary is sorted by its words", () => {
  assert.deepEqual(["OS lecture", "Standup", "Gym", "Dinner with Arjun", "Plumber", "Pay rent", "Labour law review"].map(areaOf), ["learning", "work", "health", "people", "house", "money", "work"]);
});

test("a place on the home screen can be typed, and ordinary words can't", () => {
  assert.equal(readPlace("money this week"), "/dashboard?area=money&zoom=week");
  assert.equal(readPlace("sleep today"), "/dashboard?area=health&zoom=day");
  assert.equal(readPlace("everything this year"), "/dashboard?zoom=year");
  assert.equal(readPlace("show me my work this year"), "/dashboard?area=work&zoom=year");
  for (const s of ["workday", "birthday", "monday", "today", "money", "call mum today", "week"]) assert.equal(readPlace(s), null, s);
  const say = (s: string) => readCommand(s, "Asia/Kolkata");
  assert.deepEqual(say("my week"), { kind: "read", what: "week", text: "" });
  assert.deepEqual(say("habits this week"), { kind: "page", href: "/dashboard?area=habits&zoom=week" });
  assert.deepEqual(say("spoke to Priya today"), { kind: "touch", name: "Priya" });
  assert.deepEqual(say("called home"), { kind: "touch", name: "home" });
  assert.equal(say("calendar"), null);
});

test("every area opens onto a page, and what is kept is never pruned", () => {
  const pages = new Set(PAGES.map((x) => x.href));
  for (const a of AREAS) assert.ok(pages.has(a.href), a.href);
  for (const t of ["life.goal", "people.person", "people.touch", "house.job", "house.done"]) assert.ok((NEVER_PRUNE as readonly string[]).includes(t), t);
  const none: Days = new Map();
  assert.equal(none.size, 0);
});
