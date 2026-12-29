import { NEVER_PRUNE } from "@/core/ops/retention";
import test from "node:test";
import assert from "node:assert/strict";
import { readLog, sayAct } from "@/core/day/log";
import { moveYours, packYours, tidyYours, YOURS } from "@/core/home/yours";
import { platesFor, repeatOf, isLift, type Session } from "@/core/health/lift";
import { about, frontPage, tidyTopics } from "@/core/news/page";
import { readCommand, readMeasure } from "@/lib/command";

const TZ = "Asia/Kolkata", NOW = new Date("2026-12-29T06:00:00Z");
const KNOWN = { habits: [{ id: "h1", name: "Read 20 pages" }, { id: "h2", name: "Gym" }], people: [{ id: "p1", name: "Riya" }, { id: "p2", name: "Sam" }], lifts: ["Bench press", "Squat"] };
const read = (s: string) => readLog(s, TZ, KNOWN, NOW);
const kinds = (s: string) => read(s).map((a) => a.kind).join(" ");

test("one line of mixed things comes apart into what each one is", () => {
  const got = read("gym at 8, spent 240 on lunch, bench 80 x 5, slept 7h 30, 500 ml water, talked to Riya");
  assert.deepEqual(got.map((a) => a.kind), ["task", "spend", "set", "measure", "measure", "touch"]);
  assert.equal(got[1].kind === "spend" && got[1].amount, 240);
  assert.deepEqual(got[2].kind === "set" && [got[2].lift, got[2].kg, got[2].reps], ["Bench press", 80, 5]);
  assert.equal(got[3].kind === "measure" && got[3].value, 7.5);
  assert.equal(got[5].kind === "touch" && got[5].id, "p1");
});

test("a plain day is still a list of tasks", () => {
  assert.equal(kinds("gym at 8, dbms from 10 to 12, call mum in the evening"), "task task task");
  assert.equal(kinds("buy 2 kg rice"), "task");
  assert.equal(kinds("dinner with Sam at 8"), "task");
  assert.equal(kinds("pay rent 12000"), "task");
  assert.equal(kinds("gym at 8 and email the professor at 4"), "task task");
});

test("a figure keeps its comma and a note keeps its sentence", () => {
  const [a] = read("spent ₹1,200 on shoes");
  assert.equal(a.kind === "spend" && a.amount, 1200);
  const n = read("note: ask about the lab, then the marks, and the fee");
  assert.equal(n.length, 1); assert.equal(n[0].kind, "note");
  assert.equal(kinds("8,000 steps"), "measure");
});

test("a habit or a person that isn't his is a task, not a guess", () => {
  assert.equal(kinds("did reading"), "task");
  assert.equal(kinds("did read 20 pages"), "habit");
  assert.equal(kinds("called Priya"), "task");
});

test("everything read can be put back in the box as it was typed", () => {
  for (const a of read("slept 7h, spent 90 on chai, squat 100 x 3")) assert.deepEqual(read(a.from).map((b) => b.kind), [a.kind]);
});

test("each thing says what it is in words", () => {
  assert.deepEqual(read("slept 7h 30").map((a) => a.kind !== "task" && sayAct(a)), [["7 h 30 min", "sleep"]]);
  assert.deepEqual(read("bench 80 x 5").map((a) => a.kind !== "task" && sayAct(a)), [["Bench press", "80 kg for 5"]]);
});

test("body figures are read, and nonsense ones are not", () => {
  assert.deepEqual(readMeasure("drank 2 glasses of water"), { what: "waterMl", value: 500 });
  assert.deepEqual(readMeasure("1.5 l water"), { what: "waterMl", value: 1500 });
  assert.deepEqual(readMeasure("weigh 71.2 kg"), { what: "weightKg", value: 71.2 });
  assert.deepEqual(readMeasure("8k steps"), { what: "steps", value: 8000 });
  for (const s of ["slept 40h", "weigh 5", "2 cups flour", "steps to deploy", "sleep early", "water the plants", "9 steps ahead of him"]) assert.equal(readMeasure(s), null, s);
});

test("focus is a verb with minutes, and a sentence about focus is not", () => {
  assert.deepEqual(readCommand("focus 50 on dbms", TZ, NOW), { kind: "focus", minutes: 50, on: "dbms" });
  assert.deepEqual(readCommand("focus on dbms", TZ, NOW), { kind: "focus", minutes: 25, on: "dbms" });
  assert.equal(readCommand("focus", TZ, NOW)?.kind === "focus", false);
});

test("the cluster has no hole at any width, in any order", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 400; n++) {
    const tiles = tidyYours(null).map((t) => ({ ...t, wide: rnd() < 0.4, hidden: rnd() < 0.3 })).sort(() => rnd() - 0.5), cols = 1 + (n % 4), out = packYours(tiles, cols);
    assert.deepEqual(out.map((o) => o.id).sort(), tiles.filter((t) => !t.hidden).map((t) => t.id).sort());
    let at = 0;
    for (const o of out) { assert.ok(at + o.span <= cols, "it fits in its row"); at = (at + o.span) % cols; }
    assert.equal(at, 0, "the last row is full");
  }
});

test("what was saved for the cluster comes back safe and whole", () => {
  assert.equal(tidyYours("nonsense").length, YOURS.length);
  const t = tidyYours([{ id: "mail", wide: true }, { id: "mail" }, { id: "gone" }]);
  assert.equal(t.length, YOURS.length); assert.deepEqual(t[0], { id: "mail", wide: true, hidden: false });
  assert.ok(t.slice(1).every((x) => x.hidden), "a tile he never placed waits off the board");
});

test("moving a tile steps over what is hidden and stops at the ends", () => {
  const t = [{ id: "money", wide: false, hidden: false }, { id: "mail", wide: false, hidden: true }, { id: "code", wide: false, hidden: false }] as ReturnType<typeof tidyYours>;
  assert.deepEqual(moveYours(t, "money", 1).map((x) => x.id), ["code", "mail", "money"]);
  assert.equal(moveYours(t, "money", -1), t);
});

test("the plates on each side add up to the bar", () => {
  for (let kg = 20; kg <= 260; kg += 1.25) { const p = platesFor(kg)!; assert.ok(Math.abs(20 + 2 * p.each.reduce((a, b) => a + b, 0) + p.over - kg) < 0.02, `${kg}`); assert.ok(p.over < 2.5); }
  assert.deepEqual(platesFor(100), { each: [25, 15], over: 0 });
  assert.equal(platesFor(15), null);
});

test("the last session comes back set for set, and never today's", () => {
  const s = (day: string, log?: Session["log"]): Session => ({ id: day, day, title: "Push", minutes: 40, source: "manual", exercises: [{ name: "Bench press", sets: 2, topSetKg: 80 }], log });
  const sets = [{ lift: "Bench press", kg: 75, reps: 6, at: "2026-12-26T10:00:00Z" }, { lift: "Bench press", kg: 80, reps: 5, at: "2026-12-26T10:04:00Z" }];
  const r = repeatOf([s("2026-12-29", sets), s("2026-12-26", sets), s("2026-12-20")], "2026-12-29", NOW.getTime())!;
  assert.equal(r.day, "2026-12-26"); assert.deepEqual(r.log.map((x) => x.kg), [75, 80]);
  assert.equal(new Set(r.log.map((x) => x.at)).size, 2);
  assert.equal(repeatOf([s("2026-12-20")], "2026-12-29", NOW.getTime())!.log.length, 2);
  assert.equal(repeatOf([s("2026-12-29", sets)], "2026-12-29"), null);
  assert.ok(isLift("bench")); assert.ok(!isLift("eggs"));
});

test("following something finds it by word, not by letters", () => {
  const st = (title: string) => ({ title, source: "Mint", link: title, published: 0 });
  assert.ok(about(st("AI spending slows"), "ai")); assert.ok(!about(st("He said so again"), "ai"));
  assert.ok(about(st("Banks raise rates"), "bank")); assert.ok(about(st("RBI holds the repo rate"), "repo rate"));
  assert.equal(frontPage([st("AI spending slows"), st("He said so")], { topic: "AI" }).total, 1);
  assert.deepEqual(tidyTopics([" AI ", "ai", "", 4, "!!", "Repo  rate"]), ["AI", "Repo rate"]);
});

test("what he arranged and what he follows are never cleaned away", () => {
  for (const t of ["home.yours", "news.topics"]) assert.ok((NEVER_PRUNE as readonly string[]).includes(t));
});
