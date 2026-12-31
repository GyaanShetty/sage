import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { burnOf } from "@/core/health/burn";
import { nudgeWater, paceOf, suggestWater, tidyWater, WATER } from "@/core/health/water";
import { joinDay, readPhone } from "@/core/health/phone";
import { lifts, musclesOf, oneRep, pastOf, sessionOf, worked, type SetLog } from "@/core/health/lift";
import { trainedOn } from "@/core/health/gym";
import { CATALOGUE, findLifts, muscleFor } from "@/core/fitness/catalogue";
import { begin, fold, itemOf, itemsOf, lastSet, logOf, restAfter, sumOf, tidyRoutines, weekday, type Live } from "@/core/fitness/routines";
import { zip } from "@/core/widget/zip";

const facts = { heightCm: 175, weightKg: 70, born: 2004, sex: "m" } as unknown as Parameters<typeof burnOf>[0]["facts"];
const day = { facts, kg: 70, year: 2026, steps: 10_000, distanceKm: null, phone: null, moved: [], gone: 1 };

test("a day's burn is rest and movement, and nothing in it twice", () => {
  const b = burnOf(day);
  assert.ok(b.rest! > 1500 && b.rest! < 1900, String(b.rest));
  assert.ok(b.walk > 200 && b.walk < 350, String(b.walk));
  assert.equal(b.total, b.rest! + b.active);
  // The phone's figure and the steps are the same walk, so the larger stands and they are never added.
  assert.equal(burnOf({ ...day, phone: 600 }).active, 600);
  assert.equal(burnOf({ ...day, phone: 50 }).active, b.active);
  // A run's own steps are not counted again as walking.
  const ran = burnOf({ ...day, steps: 4800, moved: [{ kind: "Run", minutes: 30, how: "moderate", kcal: null }] });
  assert.equal(ran.walk, 0); assert.ok(ran.train > 200);
  // Google Fit counts rest in, so the day comes out at its figure and not at rest twice.
  assert.equal(burnOf({ ...day, phoneAll: 2600 }).total, 2600);
  assert.equal(burnOf({ ...day, phoneAll: 900 }).total, b.total);
  assert.equal(burnOf({ ...day, phoneAll: 2300, facts: { ...facts, heightCm: null, born: null } as typeof facts }).total, 2300);
  assert.equal(burnOf({ ...day, gone: 0.5 }).rest, Math.round(b.restDay! / 2));
  assert.equal(burnOf({ ...day, facts: { ...facts, heightCm: null, born: null } as typeof facts }).total, null);
});

test("water knows how far behind you are, and only speaks when asked to", () => {
  const set = { ...WATER, remind: true };
  assert.equal(paceOf(2800, set, 15), 1400); assert.equal(paceOf(2800, set, 5), 0); assert.equal(paceOf(2800, set, 23), 2800);
  assert.equal(suggestWater(70), 2100); assert.equal(suggestWater(null), null);
  const d = { ml: 500, goal: 2800, set, hour: 15, sinceMin: 200 };
  assert.match(nudgeWater(d)!, /0\.5 l of 2\.8 l/);
  for (const not of [{ set: WATER }, { sinceMin: 20 }, { ml: 1400 }, { ml: 2800 }, { hour: 23 }, { hour: 8 }]) assert.equal(nudgeWater({ ...d, ...not }), null);
  assert.deepEqual(tidyWater({ from: 20, to: 21, cups: ["x", 5, 300], remind: "yes" }), { ...WATER, cups: [300] });
});

test("each phone app's format comes out as the same day", () => {
  const T = "2026-12-31", of = (iso: string) => iso.slice(0, 10), read = (x: unknown) => readPhone(x, T, of);
  assert.deepEqual(read({ steps: "8,420", activeKcal: "412.6 kcal" }).days, { [T]: { steps: 8420, activeKcal: 413 } });
  assert.deepEqual(read({ steps: "1200\n300\n500" }).days[T], { steps: 2000 }, "samples that weren't grouped are added up");
  assert.deepEqual(read({ data: { metrics: [{ name: "step_count", units: "count", data: [{ date: "2026-12-30 10:00:00 +0530", qty: 100 }, { date: "2026-12-30 11:00:00 +0530", qty: 50 }] }, { name: "active_energy", units: "kJ", data: [{ date: "2026-12-30 10:00:00 +0530", qty: 418.4 }] }] } }).days, { "2026-12-30": { steps: 150, activeKcal: 100 } });
  assert.deepEqual(read({ source: "health_connect", daily_totals: [{ date: T, steps: 9000, active_calories: 300, distance_meters: 6500 }], sleep: [{ session_end_time: `${T}T01:00:00Z`, duration_seconds: 27000 }] }).days[T], { steps: 9000, activeKcal: 300, distanceKm: 6.5, sleepHours: 7.5 });
  assert.deepEqual(read({ source: "health_connect", daily_totals: [{ date: T, steps: 4100, total_calories: 1702.9 }] }).days[T], { steps: 4100, totalKcal: 1703 }, "Google Fit's day");
  for (const junk of [null, [], "x", {}, { test: true }, { steps: -4 }, { steps: 9e9 }, { source: "health_connect", daily_totals: [{ date: "2027-01-05", steps: 10 }] }]) assert.deepEqual(read(junk).days, {});
  assert.deepEqual(joinDay({ steps: 900, weightKg: 71 }, { steps: 400, weightKg: 70 }, true), { steps: 900, weightKg: 70 });
  assert.deepEqual(joinDay({ steps: 900 }, { steps: 400 }, false), { steps: 400 });
});

const at = (n: number) => new Date(Date.parse("2026-12-31T10:00:00Z") + n * 60_000).toISOString();
const log: SetLog[] = [{ lift: "Bench press", kg: 40, reps: 10, at: at(0), kind: "w" }, { lift: "Bench press", kg: 80, reps: 5, at: at(3) }, { lift: "Bench press", kg: 80, reps: 4, at: at(6), kind: "f" }];

test("a warm-up is kept and never counted", () => {
  const s = sessionOf(log, { name: "Push" });
  assert.equal(s.title, "Push"); assert.equal(s.exercises[0].sets, 2);
  const session = { id: "a", day: "2026-12-31", source: "manual" as const, ...s, log }, was = pastOf([session], "Bench press")[0];
  assert.equal(was.volume, 720); assert.equal(was.top, 80); assert.equal(was.sets.length, 3); assert.equal(was.one, oneRep({ kg: 80, reps: 5 }));
  assert.equal(lifts([session])[0].best?.kg, 80);
  assert.doesNotThrow(() => sessionOf([log[0]]));
  const own = { ...session, exercises: sessionOf([{ lift: "Zorbles", kg: 5, reps: 10, at: at(0), on: "calves" }]).exercises };
  assert.ok(worked([own]).calves, "a lift of your own lights the muscle you said it works");
});

test("a workout under way puts its sets in the day and takes them out again", () => {
  const was = pastOf([{ id: "a", day: "2026-12-29", source: "manual", ...sessionOf(log), log }], "Bench press")[0];
  const item = { ...itemOf("Bench press", undefined, 3), sets: [{ kind: "w" as const, kg: null, reps: null }, { kg: null, reps: null }, { kg: null, reps: 8 }] };
  const live = begin({ name: "Push", items: [item] }, "2026-12-31", () => was, at(0));
  assert.deepEqual(live.items[0].sets.map((s) => [s.kg, s.reps]), [[40, 10], [80, 5], [80, 8]]);
  assert.deepEqual(lastSet(live.items[0].sets, 2, was) && [lastSet(live.items[0].sets, 2, was)!.reps], [4]);
  const done = (l: Live, n: number): Live => ({ ...l, items: l.items.map((i) => ({ ...i, sets: i.sets.map((s, j) => (j === n ? { ...s, at: at(n + 1) } : s)) })) });
  const other: SetLog = { lift: "Squat", kg: 100, reps: 5, at: at(-60) }, one = done(live, 1), day1 = fold([other], live, one), two = done(one, 2), day2 = fold(day1, one, two);
  assert.equal(day2.length, 3); assert.equal(sumOf(two, Date.parse(at(30))).volume, 1040); assert.equal(sumOf(two, Date.parse(at(30))).minutes, 30);
  const fixed = { ...two, items: two.items.map((i) => ({ ...i, sets: i.sets.map((s, j) => (j === 1 ? { ...s, kg: 82.5 } : s)) })) };
  assert.equal(fold(day2, two, fixed).find((s) => s.at === at(2))!.kg, 82.5, "a set put right after it was ticked is put right in the day too");
  assert.deepEqual(fold(day2, two, null), [other], "throwing it away leaves what was logged another way");
  assert.deepEqual(logOf(itemsOf(day2), "2026-12-31"), day2);
  assert.equal(restAfter([{ ...item, pair: true }, item], 0), 0); assert.equal(restAfter([{ ...item, pair: true }], 0), 120);
});

test("routines are cleaned on the way in, and a deleted one leaves the week", () => {
  const r = tidyRoutines({ list: [{ id: "abcd", name: " Push  day ", items: [{ lift: "Bench press", rest: 9999, sets: [{ kg: 80.123, reps: 5 }, { kg: -1, reps: 0, kind: "zz" }] }, { lift: "" }] }, { id: "abcd", name: "Twice" }, { name: "" }], week: ["abcd", "gone", null] });
  assert.equal(r.list.length, 1); assert.equal(r.list[0].name, "Push day"); assert.equal(r.list[0].items.length, 1); assert.equal(r.list[0].items[0].rest, 120);
  assert.deepEqual(r.list[0].items[0].sets, [{ kg: 80.12, reps: 5 }, { kg: null, reps: null }]);
  assert.deepEqual(r.week, ["abcd", null, null, null, null, null, null]);
  assert.equal(weekday("2026-12-31"), 3);
  for (const junk of [null, 4, [], { list: "x" }]) assert.equal(tidyRoutines(junk).list.length, 0);
});

test("the lift list has no doubles, and is found by name or muscle", () => {
  assert.equal(new Set(CATALOGUE.map((c) => c.name.toLowerCase())).size, CATALOGUE.length); assert.ok(CATALOGUE.length > 150);
  assert.ok(findLifts("inc dumb", "").some((l) => /incline dumbbell/i.test(l.name))); assert.ok(findLifts("hamstr", "").length > 5);
  assert.equal(findLifts("", "", ["Zorbles"])[0].name, "Zorbles");
  // Whatever the name alone says, the muscle the list gives is the one lit.
  for (const c of CATALOGUE) assert.ok(musclesOf(c.name).main.includes(c.muscle) || muscleFor(c.name) === c.muscle, c.name);
});

test("only a real day that has happened can be written to", () => {
  const now = "2026-12-31";
  assert.equal(trainedOn(undefined, now), "2026-12-31"); assert.equal(trainedOn("2026-12-20", now), "2026-12-20");
  for (const bad of ["2027-01-02", "2024-01-01", "nope", 5]) assert.equal(trainedOn(bad, now), null);
});

const read = (p: string) => fs.readFileSync(p, "utf8");
test("the phone's key can only write figures, and the widget's can only do its three things", () => {
  assert.match(read("app/api/webhook/health/route.ts"), /linkOpens\("phone"/); assert.match(read("app/api/webhook/glance/route.ts"), /linkOpens\("glance"/);
  const links = read("core/health/links.ts"); assert.match(links, /timingSafeEqual/); assert.match(links, /link:\$\{l\}:\$\{n\}/);
  // One key must not open the other's door.
  assert.doesNotMatch(read("app/api/webhook/health/route.ts"), /"glance"/); assert.doesNotMatch(read("app/api/webhook/glance/route.ts"), /"phone"/);
  for (const f of fs.readdirSync("ops/extension").filter((n) => /\.(js|html)$/.test(n))) assert.doesNotMatch(read(path.join("ops/extension", f)), /innerHTML|eval\(|CRON_SECRET/);
  const m = JSON.parse(read("ops/extension/manifest.json")); assert.deepEqual(m.host_permissions, ["https://sage.invalid/*"]); assert.ok(!m.permissions.includes("tabs"));
});

test("the download is a zip that opens", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip-")), f = path.join(dir, "a.zip");
  fs.writeFileSync(f, zip([{ name: "x/a.txt", data: Buffer.from("héllo") }, { name: "x/b.bin", data: Buffer.from([0, 255, 3]) }]));
  const out = execFileSync("python3", ["-I", "-c", "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),z.namelist(),z.read('x/a.txt').decode())", f], { encoding: "utf8" });
  fs.rmSync(dir, { recursive: true }); assert.match(out, /None \['x\/a\.txt', 'x\/b\.bin'\] héllo/);
});
