import test from "node:test";
import assert from "node:assert/strict";
import { musclesOf, MUSCLE_NAMES, type Lift, type Muscle, type Session } from "@/core/health/lift";
import { ACTIVE, allowed, closers, DAYS, FOODS, findFood, readFood, targetOf, total, type Eats, type Facts } from "@/core/fitness/food";
import { canDo, KITS, MOVES, movesFor } from "@/core/fitness/moves";
import { GUIDE, muscleFrom, ORDER, standing } from "@/core/fitness/muscles";
import { nextDay, nextSet, planOf, sayWeek, setsIn, trend, week, type Aim, type Setup } from "@/core/fitness/plan";
import { readLog, sayAct } from "@/core/day/log";
import { FRESH, tidyFood, tidyProfile } from "@/core/fitness/profile";
import { readCommand } from "@/lib/command";
import { minutesOf, ROUTINES, stepsOf, STRETCHES, stretchesFor } from "@/core/fitness/stretch";
import { RULES, SOURCES } from "@/core/fitness/good";

test("a set of any lift on the page lights the muscle it is listed under", () => {
  for (const m of MOVES) assert.ok(musclesOf(m.name).main.includes(m.muscle), `${m.name} lights ${musclesOf(m.name).main} and not ${m.muscle}`);
  assert.equal(new Set(MOVES.map((m) => m.name)).size, MOVES.length);
});

test("every muscle has a guide, lifts with and without a gym, and a stretch", () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(MUSCLE_NAMES).sort());
  for (const m of ORDER) {
    assert.ok(movesFor(m).length >= 2, m);
    assert.ok(movesFor(m, "bells").length >= 1, `${m} with dumbbells`);
    if (m !== "forearm") assert.ok(movesFor(m, "none").length >= 1, `${m} with nothing`);
    assert.ok(stretchesFor(m).length >= 1, `${m} stretch`);
    assert.ok(GUIDE[m].week[0] < GUIDE[m].week[1]);
  }
});

test("the calories in each food are what its protein, carbohydrate and fat add up to", () => {
  for (const f of FOODS) {
    const sum = f.protein * 4 + f.carbs * 4 + f.fat * 9;
    if (f.kcal > 10) assert.ok(Math.abs(sum - f.kcal) <= Math.max(6, f.kcal * 0.13), `${f.name}: says ${f.kcal}, adds up to ${Math.round(sum)}`);
    assert.ok(f.fibre <= f.carbs + 0.1, f.name);
    assert.equal(findFood(f.name)?.name, f.name, `${f.name} is found by its own name`);
  }
});

test("what was eaten is read with its amounts", () => {
  const r = (s: string) => { const x = readFood(s); return { got: x.got.map((g) => `${g.name}: ${g.amount}`), unknown: x.unknown }; };
  assert.deepEqual(r("2 roti, dal and 150g paneer"), { got: ["Roti: 2 pieces", "Dal: 1 katori", "Paneer: 150 g"], unknown: [] });
  assert.deepEqual(r("I had three boiled eggs with 2 slices of brown bread for breakfast").got, ["Boiled egg: 3 eggs", "Brown bread: 2 slices"]);
  assert.deepEqual(r("half a banana").got, ["Banana: half banana"]);
  assert.deepEqual(r("20 almonds").got, ["Almonds: 20 almonds"]);
  assert.deepEqual(r("a scoop of whey + dragonfruit bowl"), { got: ["Whey protein: 1 scoop"], unknown: ["dragonfruit bowl"] });
  assert.equal(readFood("2 roti").got[0].kcal, 208);
  assert.equal(readFood("200 g chicken breast").got[0].protein, 62);
  assert.equal(readFood("0.5 kg paneer").got[0].kcal, 1490);
  assert.equal(findFood("palak paneer")?.name, "Palak paneer");
  assert.equal(findFood("egg whites")?.name, "Egg white");
  assert.equal(findFood("peanut butter")?.name, "Peanut butter");
  assert.equal(findFood("steak"), undefined, "tea is not in steak");
  assert.deepEqual(readFood("").got, []);
});

const me: Facts = { sex: "male", born: 2004, heightCm: 175, weightKg: 70, active: 2, goal: "gain" };
test("the target follows the equation, and says no to cutting where it would do harm", () => {
  const t = targetOf(me, 2026)!, rest = 10 * 70 + 6.25 * 175 - 5 * 22 + 5;
  assert.equal(t.keep, Math.round((rest * ACTIVE[2][1]) / 10) * 10);
  assert.ok(t.kcal > t.keep && t.kcal <= t.keep + 350);
  assert.equal(t.protein, 112);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) < 12);
  const cut = targetOf({ ...me, goal: "lose" }, 2026)!;
  assert.ok(cut.kcal < cut.keep && cut.keep - cut.kcal <= 510);
  const young = targetOf({ ...me, goal: "lose", born: 2010 }, 2026)!;
  assert.equal(young.kcal, young.keep); assert.match(young.note, /18/);
  const light = targetOf({ ...me, goal: "lose", weightKg: 58 }, 2026)!;
  assert.equal(light.kcal, light.keep); assert.match(light.note, /light/);
  const small = targetOf({ sex: "female", born: 1996, heightCm: 150, weightKg: 50, active: 0, goal: "lose" }, 2026)!;
  assert.ok(small.kcal >= 1300, "never under what a body needs lying still");
  assert.equal(targetOf({ ...me, heightCm: null }, 2026), null);
  assert.equal(targetOf({ ...me, heightCm: 17 }, 2026), null);
});

test("the sample days are read by the same reader, fit how somebody eats, and have enough protein", () => {
  for (const eats of Object.keys(DAYS) as Eats[]) {
    const all = DAYS[eats].flatMap((m) => { const r = readFood(m.lines); assert.deepEqual(r.unknown, [], m.lines); return r.got; });
    for (const g of all) assert.ok(allowed(FOODS.find((f) => f.name === g.name)!, eats), `${g.name} in ${eats}`);
    const t = total(all);
    assert.ok(t.protein >= 95 && t.kcal >= 1500 && t.kcal <= 2600, `${eats}: ${t.kcal} kcal, ${t.protein} g`);
  }
  const c = closers({ kcal: 500, protein: 40 }, "veg");
  assert.ok(c.length >= 3 && c.every((x) => allowed(x.food, "veg") && x.sums.kcal <= 500));
  assert.deepEqual(closers({ kcal: 500, protein: 3 }, "all"), []);
});

test("every plan can be made with what you have and reaches the whole body", () => {
  const big: Muscle[] = ["chest", "upper-back", "deltoids", "quadriceps", "hamstring", "gluteal"];
  for (const days of [2, 3, 4, 5, 6] as Setup["days"][]) for (const [kit] of KITS) for (const aim of ["start", "size", "strength"] as Aim[]) {
    const p = planOf({ days, kit, aim }), w = setsIn(p), tag = `${days} ${kit} ${aim}`;
    assert.equal(p.length, days, tag);
    for (const d of p) { assert.ok(d.slots.length >= 5, `${tag} ${d.name}`); assert.equal(new Set(d.slots.map((s) => s.move.name)).size, d.slots.length, tag); for (const s of d.slots) assert.ok(canDo(s.move, kit), `${tag} ${s.move.name}`); }
    for (const m of big) assert.ok((w[m] ?? 0) >= (aim === "start" ? 3 : 5), `${tag} gives ${m} ${w[m] ?? 0}`);
  }
  const four = setsIn(planOf({ days: 4, kit: "gym", aim: "size" }));
  for (const m of big) assert.ok(four[m]! >= GUIDE[m].week[0] * 0.9 && four[m]! <= GUIDE[m].week[1] * 1.3, `${m} ${four[m]}`);
  assert.ok(!planOf({ days: 3, kit: "gym", aim: "start" }).some((d) => d.slots.some((s) => /Nordic|^Deadlift/.test(s.move.name))));
});

const ses = (day: string, ...ex: [string, number][]): Session => ({ id: day, day, title: "Gym", minutes: 60, source: "manual", exercises: ex.map(([name, sets]) => ({ name, sets, topSetKg: 50 })) });
test("today's session is the one you started, else the one that has waited", () => {
  const p = planOf({ days: 4, kit: "gym", aim: "size" }), all = (i: number): [string, number][] => p[i].slots.map((s) => [s.move.name, 3]);
  assert.equal(nextDay(p, [], "2026-12-31"), 0);
  assert.ok(/Lower/.test(p[nextDay(p, [ses("2026-12-30", ...all(0))], "2026-12-31")].name));
  assert.equal(p[nextDay(p, [ses("2026-12-28", ...all(0)), ses("2026-12-29", ...all(1))], "2026-12-31")].name, "Upper B");
  assert.equal(nextDay(p, [ses("2026-12-31", [p[3].slots[0].move.name, 1])], "2026-12-31"), 3);
});

test("the next set adds a rep, then adds weight", () => {
  const slot = planOf({ days: 4, kit: "gym", aim: "size" })[0].slots.find((s) => s.move.name === "Bench press")!, [lo, hi] = slot.reps;
  const known = (kg: number, reps: number | null): Lift[] => [{ name: "Bench press", best: null, last: { kg, reps, sets: 3, day: "2026-12-28" }, sessions: [] }];
  assert.deepEqual([nextSet(slot, known(60, lo)).kg, nextSet(slot, known(60, lo)).reps], [60, lo + 1]);
  assert.deepEqual([nextSet(slot, known(60, hi)).kg, nextSet(slot, known(60, hi)).reps], [62.5, lo]);
  assert.equal(nextSet(slot, []).kg, 20, "an empty bar");
  assert.equal(nextSet({ ...slot, move: MOVES.find((m) => m.name === "Chin-up")! }, []).kg, null);
  assert.equal(nextSet(slot, known(60, null)).kg, 60);
});

test("the week is counted against what each muscle wants", () => {
  const s = [ses("2026-12-30", ["Bench press", 6]), ses("2026-12-20", ["Bench press", 9])];
  assert.equal(week(s, "2026-12-31").find((x) => x.muscle === "chest")!.sets, 6);
  assert.deepEqual(trend(s, "2026-12-31", "chest", 2).map((x) => x.sets), [9, 6]);
  assert.match(sayWeek(s, "2026-12-31"), /1 day trained.*could do with more/);
  assert.match(sayWeek([], "2026-12-31"), /Nothing trained/);
  assert.deepEqual([standing(0, [10, 20]), standing(4, [10, 20]), standing(12, [10, 20]), standing(25, [10, 20])], ["none", "under", "in", "over"]);
});

test("routines are made of stretches that exist, and sides are counted twice", () => {
  const ids = new Set(STRETCHES.map((s) => s.id));
  for (const r of ROUTINES) { for (const id of r.of) assert.ok(ids.has(id), `${r.name}: ${id}`); const m = minutesOf(r.of); assert.ok(m >= 2 && m <= 12, `${r.name} ${m}`); }
  assert.deepEqual(stepsOf(["pigeon", "child"]).map((s) => s.side), ["left", "right", ""]);
});

test("muscles go by the names people use, and what is claimed says where it is from", () => {
  for (const [said, m] of [["lats", "upper-back"], ["my lower back", "lower-back"], ["bigger arms, biceps", "biceps"], ["six pack", "abs"], ["butt", "gluteal"], ["inner thigh", "adductors"], ["quads", "quadriceps"], ["shoulders", "deltoids"], ["calf", "calves"], ["traps", "trapezius"]] as const) assert.equal(muscleFrom(said), m, said);
  assert.equal(muscleFrom("the budget"), null);
  const ids = new Set(SOURCES.map((s) => s.id));
  for (const r of RULES) for (const f of r.from ?? []) assert.ok(ids.has(f), f);
  for (const s of SOURCES) assert.match(s.doi, /^10\.\d{4,}\//);
});

test("food said in the Home box is one meal, and stops where the food stops", () => {
  const r = (s: string) => readLog(s, "Asia/Kolkata").map((a) => (a.kind === "ate" ? `ate ${a.text}` : a.kind === "task" ? `task ${a.title}` : a.kind));
  assert.deepEqual(r("ate 2 roti, dal and 100g paneer"), ["ate 2 roti, dal and 100g paneer"]);
  assert.deepEqual(r("ate 3 eggs, spent 240 on lunch, slept 7h"), ["ate 3 eggs", "spend", "measure"]);
  assert.deepEqual(r("ate 2 idli, buy milk"), ["ate 2 idli", "task Buy milk"]);
  assert.deepEqual(r("ate 2 idli, a bowl of curd and 1/2 banana"), ["ate 2 idli, a bowl of curd and 1/2 banana"]);
  assert.deepEqual(r("had tea with Sam"), ["task Had tea with Sam"]);
  assert.deepEqual(r("had a call with Sam"), ["task Had a call with Sam"]);
  assert.notEqual(readCommand("ate out with Sam", "Asia/Kolkata", new Date())?.kind, "ate");
  assert.equal(readCommand("I ate a banana and a scoop of whey", "Asia/Kolkata", new Date())?.kind, "ate");
  assert.equal(readCommand("had chai", "Asia/Kolkata", new Date())?.kind, "ate");
  assert.deepEqual(sayAct({ kind: "ate", text: "2 roti" }), ["2 roti", "208 kcal, 6 g protein"]);
});

test("what is kept about you and your food is held to what each can be", () => {
  const p = tidyProfile({ facts: { heightCm: "175", weightKg: 9999, born: 1700, sex: "x", active: 9, goal: "win" }, setup: { days: 9, kit: "rocket" }, eats: "all", set: { facts: 1 } }, 2026);
  assert.deepEqual(p, { ...FRESH, facts: { ...FRESH.facts, heightCm: 175 }, eats: "all" });
  assert.deepEqual(tidyFood([{ name: "", kcal: 3 }, { name: "Soup", kcal: "lots" }, { name: "Dal", kcal: -4 }]), []);
  const [f] = tidyFood([{ id: "abcd-1", name: " Dal  tadka ", amount: "1 katori", kcal: 181.6, protein: 10.52, carbs: 9999, at: "2026-12-31T08:00:00Z" }]);
  assert.deepEqual(f, { id: "abcd-1", name: "Dal tadka", amount: "1 katori", kcal: 182, protein: 10.5, carbs: 0, fat: 0, fibre: 0, at: "2026-12-31T08:00:00.000Z" });
});
