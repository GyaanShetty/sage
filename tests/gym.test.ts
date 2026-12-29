import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readDay, turnOver } from "@/core/day/plan";
import { isBest, lifts, musclesOf, nameLift, readSet, sayWorked, sessionOf, worked, type Session, type SetLog } from "@/core/health/lift";

const TZ = "Asia/Kolkata";
const at = (iso: string) => new Date(iso);
const here = (d: Date | null) => d && new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).replace(",", "");

test("a sentence becomes the things in it, each at its own time", () => {
  // 18:42 on Tuesday 29 December, where they are.
  const now = at("2026-12-29T13:12:00Z");
  const d = readDay("gym at 8, call Sam at 9 and pay the rent friday", TZ, now);
  assert.deepEqual(d.map((x) => [x.title, here(x.at), x.guessed]), [
    ["Gym", "29 Dec 20:00", true], ["Call Sam", "29 Dec 21:00", true], ["Pay the rent", "01 Jan 18:00", false],
  ]);
  assert.deepEqual(readDay("call mum and dad at 9pm", TZ, now).map((x) => [x.title, here(x.at), x.guessed]), [["Call mum and dad", "29 Dec 21:00", false]]);
  assert.deepEqual(readDay("buy milk", TZ, now).map((x) => [x.title, x.at]), [["Buy milk", null]]);
  assert.deepEqual(readDay(" , and ", TZ, now), []);
  // Seven in the morning is still ahead at six.
  assert.equal(here(readDay("run at 7", TZ, at("2026-12-29T00:30:00Z"))[0].at), "29 Dec 07:00");
  // Both of today's have gone, so it is tomorrow's first.
  assert.equal(here(readDay("run at 7", TZ, at("2026-12-29T16:00:00Z"))[0].at), "30 Dec 07:00");
  // A day was named, so the guess stays on it.
  assert.equal(here(readDay("gym tomorrow at 8", TZ, now)[0].at), "30 Dec 08:00");
  assert.equal(here(turnOver(at("2026-12-30T02:30:00Z"), TZ)), "30 Dec 20:00");
  assert.equal(here(turnOver(at("2026-12-30T14:30:00Z"), TZ)), "30 Dec 08:00");
});

test("a set is read however it was typed", () => {
  const set = (s: string, known?: string[], last?: string) => { const r = readSet(s, known, last); return r && [r.lift, r.kg, r.reps, r.sets]; };
  assert.deepEqual(set("bench 80 x 5"), ["Bench press", 80, 5, 1]);
  assert.deepEqual(set("bench 80x5x3"), ["Bench press", 80, 5, 3]);
  assert.deepEqual(set("Squat 100kg 5 reps"), ["Squat", 100, 5, 1]);
  assert.deepEqual(set("squat 3x8 @ 60"), ["Squat", 60, 8, 3]);
  assert.deepEqual(set("bench 190 lb x 5"), ["Bench press", 86, 5, 1]);
  assert.deepEqual(set("pull ups 12"), ["Pull-up", 0, 12, 1]);
  assert.deepEqual(set("pull ups 3x12"), ["Pull-up", 0, 12, 3]);
  assert.deepEqual(set("82.5 x 5", [], "Bench press"), ["Bench press", 82.5, 5, 1]);
  assert.equal(set("82.5 x 5"), null, "another set of what?");
  for (const s of ["", "hello", "bench", "bench 900 x 5", "bench 80 x 0"]) assert.equal(set(s), null, s);
  assert.equal(nameLift("bench", ["Bench Press (Barbell)", "Squat (Barbell)"]), "Bench Press (Barbell)", "their own name for it wins");
});

test("every muscle a lift can light is on the figure", async () => {
  const { FRONT, BACK } = await import("@/features/health/figure-data");
  const drawn = new Set([...Object.keys(FRONT), ...Object.keys(BACK)]);
  const names = ["Bench Press (Barbell)", "Squat (Barbell)", "Romanian Deadlift", "Deadlift", "Lat Pulldown (Cable)", "Seated Cable Row", "Bicep Curl (Dumbbell)", "Triceps Pushdown", "Standing Calf Raise", "Leg Extension (Machine)", "Lying Leg Curl (Machine)", "Overhead Press (Barbell)", "Lateral Raise (Dumbbell)", "Hip Thrust (Barbell)", "Plank", "Russian Twist", "Shrug (Dumbbell)", "Hanging Leg Raise", "Face Pull", "Incline Bench Press (Dumbbell)", "Triceps Dip", "Hammer Curl"];
  for (const n of names) {
    const m = musclesOf(n);
    assert.ok(m.main.length, `${n} works something`);
    for (const x of [...m.main, ...m.also]) assert.ok(drawn.has(x), `${n} lights ${x}`);
  }
  assert.deepEqual(musclesOf("Lying Leg Curl").main, ["hamstring"]);
  assert.deepEqual(musclesOf("Triceps Dip").main, ["triceps"]);
  assert.deepEqual(musclesOf("Lateral Raise").main, ["deltoids"]);
  assert.match(fs.readFileSync("features/health/figure-data.ts", "utf8"), /Copyright \(c\) 2022 ELABBASSI Hicham/, "the licence asks for this");
});

test("a day of sets folds into the session everything else reads", () => {
  const s = (lift: string, kg: number, reps: number, m: number): SetLog => ({ lift, kg, reps, at: new Date(Date.UTC(2026, 11, 29, 12, m)).toISOString() });
  const log = [s("Bench press", 80, 5, 0), s("Bench press", 82.5, 5, 4), s("Overhead press", 50, 8, 20)];
  const one = sessionOf(log);
  assert.equal(one.title, "Push day");
  assert.equal(one.minutes, 22);
  assert.equal(one.volumeKg, 1213);
  assert.deepEqual(one.exercises, [{ name: "Bench press", sets: 2, topSetKg: 82.5 }, { name: "Overhead press", sets: 1, topSetKg: 50 }]);
  assert.equal(worked([one]).chest, 2);
  assert.match(sayWorked(worked([one])), /^Chest 2 sets/);
  assert.equal(sayWorked({}), "");

  const old: Session = { id: "a", day: "2026-12-22", title: "Push day", minutes: 40, source: "manual", exercises: [{ name: "Bench press", sets: 3, topSetKg: 80 }], log: [s("Bench press", 80, 5, 0)] };
  const before = lifts([old]);
  assert.deepEqual(before[0].best, { kg: 80, reps: 5, day: "2026-12-22" });
  assert.ok(isBest({ lift: "Bench press", kg: 82.5, reps: 3 }, before, []));
  assert.ok(isBest({ lift: "Bench press", kg: 80, reps: 6 }, before, []), "one more rep at the same weight");
  assert.ok(!isBest({ lift: "Bench press", kg: 80, reps: 5 }, before, []));
  assert.ok(!isBest({ lift: "Bench press", kg: 82.5, reps: 5 }, before, [s("Bench press", 85, 1, 0)]), "beaten already today");
  assert.ok(!isBest({ lift: "Row", kg: 60, reps: 5 }, before, []), "the first of anything beats nothing");
});

test("sets logged here stay this page's to change, and Hevy's stay Hevy's", async () => {
  const { normaliseWorkout } = await import("@/core/health/store");
  assert.equal(normaliseWorkout("1", { by: "sage", type: "Push day", volumeKg: 1200, day: "2026-12-29" }, "2026-12-29T12:00:00Z").source, "manual");
  assert.equal(normaliseWorkout("2", { externalId: "x", title: "Push", volumeKg: 1200, at: "2026-12-29T12:00:00Z" }, "2026-12-29T12:00:00Z").source, "hevy");
  const { tidyLog } = await import("@/core/health/gym");
  assert.equal(tidyLog([{ lift: "", kg: 1, reps: 1, at: "2026-12-29T12:00:00Z" }]), null);
  assert.equal(tidyLog([{ lift: "Bench press", kg: -1, reps: 1, at: "2026-12-29T12:00:00Z" }]), null);
  assert.equal(tidyLog([{ lift: "Bench press", kg: 80, reps: 5, at: "2026-12-29T12:00:00Z" }])!.length, 1);
});
