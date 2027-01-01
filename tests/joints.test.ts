import { test } from "node:test";
import assert from "node:assert/strict";
import { liftNamed } from "@/core/fitness/catalogue";
import { beat, DRILLS, drillAt, JOINT_RULES, JOINT_SOURCES, jointAt, jointFrom, JOINTS, lastOf, levelsOf, minutesOf, MIXES, noteOf, readyOf, stepsOf, timeOf, TYPE } from "@/core/fitness/joints";
import { MUSCLE_NAMES } from "@/core/health/lift";
import { sessionFrom } from "@/core/health/gym";

const s = (day: string, note: string) => ({ day, title: TYPE, note });

test("every set is made of drills that exist, and fits in half an hour", () => {
  const ids = new Set(DRILLS.map((d) => d.id)), used = new Set<string>();
  assert.equal(ids.size, DRILLS.length);
  for (const of of [...JOINTS.flatMap((j) => levelsOf(j).map((l) => j.sets[l]!)), ...MIXES.map((m) => m.of)]) { for (const id of of) { assert.ok(ids.has(id), id); used.add(id); } assert.ok(minutesOf(of) >= 4 && minutesOf(of) <= 25, `${of.join()} ${minutesOf(of)}`); }
  assert.deepEqual([...ids].filter((i) => !used.has(i)), [], "nothing written and never shown");
  for (const j of JOINTS) for (const l of ["start", "load"] as const) assert.ok(j.sets[l]?.length, `${j.id} ${l}`);
  // A tendon is loaded slowly or held. Every Load set has to do one of the two.
  for (const j of JOINTS) assert.ok(j.sets.load!.some((i) => drillAt(i).sort === "slow"), j.id);
});

test("a drill is timed or counted, and the ones that can be logged are in the gym's list", () => {
  for (const d of DRILLS) {
    assert.ok(d.secs ? !d.reps && !d.tempo : d.reps && d.tempo, d.id); assert.ok(d.muscle in MUSCLE_NAMES); assert.ok(timeOf(d) >= 10 && timeOf(d) <= 80, `${d.id} ${timeOf(d)}`);
    if (d.sort !== "move") assert.ok(liftNamed(d.name), d.name);
  }
});

test("both sides are done before the rest, and each set is counted", () => {
  const list = stepsOf(["calf-slow"]);
  assert.deepEqual(list.map((x) => `${x.set}${x.side[0]}`), ["1l", "1r", "2l", "2r", "3l", "3r"]);
  assert.ok(list[2].rest > list[1].rest);
  assert.equal(stepsOf(["wall-sit"])[1].rest, drillAt("wall-sit").rest);
});

test("a slow set says where in the rep you are", () => {
  const d = drillAt("calf-slow"); // up 3, hold 1, down 3
  assert.deepEqual(beat(d, 0), { rep: 1, cue: "Up", left: 3 }); assert.deepEqual(beat(d, 3), { rep: 1, cue: "Hold", left: 1 }); assert.deepEqual(beat(d, 4), { rep: 1, cue: "Down", left: 3 }); assert.deepEqual(beat(d, 7), { rep: 2, cue: "Up", left: 3 });
  assert.equal(beat(d, timeOf(d))!.rep, d.reps); assert.equal(beat(drillAt("wall-sit"), 3), null);
  // A part of no seconds is passed over, never counted down from nought.
  assert.deepEqual(beat(drillAt("step-down"), 4), { rep: 1, cue: "Back up", left: 1 });
});

test("a joint that was loaded gets a clear day, and a mix counts for all its joints", () => {
  const ankle = jointAt("ankle")!, log = [s("2027-01-03", "Runner's legs"), s("2027-01-04", noteOf(ankle, "start")), { day: "2027-01-05", title: "Stretching", note: "Hips" }];
  assert.deepEqual(lastOf(log, "ankle"), { day: "2027-01-04", level: "start", loaded: "2027-01-03", times: 2 });
  assert.equal(readyOf(lastOf(log, "ankle"), "2027-01-04").rest, true); assert.equal(readyOf(lastOf(log, "ankle"), "2027-01-05").rest, false);
  assert.equal(lastOf(log, "wrist"), null); assert.equal(readyOf(null, "").say, "", "says nothing until it knows the day");
  for (const j of JOINTS) for (const l of levelsOf(j)) assert.equal(lastOf([s("2027-01-01", noteOf(j, l))], j.id)?.level, l);
  assert.equal(sessionFrom("x", { type: TYPE, note: "Ankle, load", day: "2027-01-01", minutes: 9 }, "2027-01-01T00:00:00Z").note, "Ankle, load");
});

test("words people use find the joint, and every claim has its source", () => {
  for (const [w, id] of [["my Achilles", "ankle"], ["jumper's knee", "knee"], ["tennis elbow", "elbow"], ["stiff wrists", "wrist"], ["groin", "hip"], ["rotator cuff", "shoulder"]]) assert.equal(jointFrom(w), id);
  const cited = new Set(JOINT_RULES.flatMap((r) => r.from ?? []));
  assert.deepEqual([...cited].sort(), JOINT_SOURCES.map((x) => x.id).sort());
  for (const x of JOINT_SOURCES) assert.match(x.doi, /^10\.\d{4,}\//);
});
