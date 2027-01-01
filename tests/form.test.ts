import test from "node:test";
import assert from "node:assert/strict";
import { bodyOf, FORM, formFor, formMove, reviewOf, sayReps, stickOf, Watcher, type Mark, type MoveId } from "@/core/fitness/form";
import { liftNamed } from "@/core/fitness/catalogue";

const rad = (d: number) => (d * Math.PI) / 180, ASPECT = 16 / 9;
interface Pose { lean?: number; shin?: number; knee?: number; arm?: number; elbow?: number; /** Trunk laid down, for a push-up. */ flat?: boolean; line?: number; heel?: number; x?: number; v?: number; square?: number }
/** A body seen from the side, facing right, drawn from its angles. Lengths are shares of the picture's height. */
function pose(p: Pose): Mark[] {
  const T = 0.22, L = 0.2, U = 0.13, out: Mark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0.95 }));
  const put = (l: number, x: number, y: number) => { for (const [i, off] of [[l, 0], [l + 1, (p.square ?? 0) * T]] as const) out[i] = { x: (x + off + (p.x ?? 0)) / ASPECT, y, visibility: (i === l ? 0.95 : 0.8) * (p.v ?? 1) }; };
  let sh: [number, number], hip: [number, number], knee: [number, number], ank: [number, number];
  if (p.flat) {
    // Hands at 0.9 down. The shoulder is over them by however straight the arm is.
    const arm = 2 * U * Math.sin(rad((p.elbow ?? 175) / 2)), sag = rad(p.line ?? 0) / 2;
    sh = [1.2, 0.9 - arm]; hip = [sh[0] - T, sh[1] + 0.03 + Math.tan(sag) * T * 1.02]; knee = [hip[0] - L, sh[1] + 0.06]; ank = [knee[0] - L, knee[1] + 0.03];
    const mid: [number, number] = [sh[0] - U * Math.cos(rad((p.elbow ?? 175) / 2)), 0.9 - arm / 2];
    put(7, sh[0] + 0.07, sh[1] - 0.02); put(11, ...sh); put(13, ...mid); put(15, sh[0], 0.9); put(23, ...hip); put(25, ...knee); put(27, ...ank); put(29, ank[0] - 0.02, ank[1]); put(31, ank[0], ank[1] + 0.04);
    return out;
  }
  const shin = rad(p.shin ?? 2), thigh = shin - rad(180 - (p.knee ?? 176)), lean = rad(p.lean ?? 3);
  ank = [0.9, 0.9]; knee = [ank[0] + L * Math.sin(shin), ank[1] - L * Math.cos(shin)]; hip = [knee[0] + L * Math.sin(thigh), knee[1] - L * Math.cos(thigh)]; sh = [hip[0] + T * Math.sin(lean), hip[1] - T * Math.cos(lean)];
  const a = rad(p.arm ?? 5) - lean, el: [number, number] = [sh[0] + U * Math.sin(a), sh[1] + U * Math.cos(a)], f = a + rad(180 - (p.elbow ?? 170)), wr: [number, number] = [el[0] + U * Math.sin(f), el[1] + U * Math.cos(f)];
  put(7, sh[0], sh[1] - 0.08); put(11, ...sh); put(13, ...el); put(15, ...wr); put(23, ...hip); put(25, ...knee); put(27, ...ank); put(29, ank[0] - 0.02, 0.92 - (p.heel ?? 0)); put(31, ank[0] + 0.07, 0.92);
  return out;
}
/** Runs reps through at thirty pictures a second, down and back up between two poses. */
function run(id: MoveId, from: Pose, to: Pose | Pose[], reps: number, { down = 1100, up = 900, w = new Watcher(formMove(id)!), t = 0 } = {}) {
  const mix = (b: Pose, k: number): Pose => Object.fromEntries([...new Set([...Object.keys(from), ...Object.keys(b)])].map((x) => { const p = from[x as keyof Pose], q = b[x as keyof Pose]; return [x, typeof p === "number" || typeof q === "number" ? ((p as number) ?? (q as number)) + (((q as number) ?? (p as number)) - ((p as number) ?? (q as number))) * k : p ?? q]; })) as Pose;
  const show = (ms: number, k: (s: number) => number, b: Pose) => { for (let e = 0; e < ms; e += 33) { t += 33; w.push(pose(mix(b, k(e / ms))), ASPECT, t); } }, ease = (s: number) => (1 - Math.cos(Math.PI * s)) / 2;
  show(600, () => 0, from);
  for (let i = 0; i < reps; i++) { const b = Array.isArray(to) ? to[i % to.length] : to; show(down, ease, b); show(up, (s) => 1 - ease(s), b); show(250, () => 0, b); }
  return { w, t };
}
const ids = (w: Watcher) => reviewOf(w.move, w.reps).notes.map((n) => n.id);
const STAND: Pose = { knee: 176, shin: 2, lean: 3, heel: 0 }, DEEP: Pose = { knee: 72, shin: 28, lean: 38 }, HIGH: Pose = { knee: 110, shin: 18, lean: 30 };

test("the drawn body has the angles it was drawn with, whatever the picture's shape", () => {
  for (const k of [72, 100, 140]) { const b = bodyOf(stickOf(pose({ knee: k, shin: 25, lean: 35 }), ASPECT, 0)); assert.ok(Math.abs(b.knee - k) < 1, `${b.knee}`); assert.ok(Math.abs(b.lean - 35) < 1); assert.ok(Math.abs(b.shin - 25) < 1); }
  assert.ok(Math.abs(bodyOf(stickOf(pose({ elbow: 60 }), ASPECT, 0)).elbow - 60) < 1);
});
test("squats are counted, and good ones are left alone", () => {
  const { w } = run("squat", STAND, DEEP, 5); assert.equal(w.reps.length, 5); assert.deepEqual(ids(w), []);
  const r = reviewOf(w.move, w.reps); assert.equal(r.clean, 5); assert.ok(r.down! > 0.7 && r.down! < 1.5, String(r.down));
});
test("the reps that stopped high are the ones named", () => {
  const { w } = run("squat", STAND, [DEEP, HIGH, DEEP], 6), r = reviewOf(w.move, w.reps);
  assert.equal(w.reps.length, 6); assert.deepEqual(r.notes.map((n) => [n.id, n.reps]), [["short", [2, 5]]]); assert.equal(r.clean, 4);
});
test("chest, heels and a fast drop each get their own note", () => {
  assert.ok(ids(run("squat", STAND, { ...DEEP, shin: 15, lean: 62 }, 3).w).includes("lean"));
  assert.deepEqual(ids(run("squat", STAND, { ...DEEP, heel: 0.05 }, 3).w), ["heel"]);
  assert.ok(ids(run("squat", STAND, DEEP, 3, { down: 420 }).w).includes("drop"));
});
test("a knee that bends a little is not a rep, and neither is walking", () => {
  assert.equal(run("squat", STAND, { knee: 145, shin: 8, lean: 8 }, 4).w.reps.length, 0);
  const w = new Watcher(formMove("squat")!); let t = 0;
  for (let i = 0; i < 200; i++) { t += 33; w.push(pose({ knee: 145 + 31 * Math.cos(i / 4), shin: 10, x: -0.6 + i * 0.014 }), ASPECT, t); }
  assert.equal(w.reps.length, 0);
});
test("getting up from a seat before the set doesn't count", () => {
  const w = new Watcher(formMove("squat")!); let t = 0;
  for (let i = 0; i < 40; i++) { t += 33; w.push(pose(DEEP), ASPECT, t); }
  for (let i = 0; i < 30; i++) { t += 33; w.push(pose(STAND), ASPECT, t); }
  assert.equal(w.reps.length, 0);
});
test("push-ups: depth, sagging and the top", () => {
  const TOP: Pose = { flat: true, elbow: 172, line: 0 };
  const good = run("push", TOP, { flat: true, elbow: 78, line: 0 }, 4).w; assert.equal(good.reps.length, 4); assert.deepEqual(ids(good), []);
  assert.deepEqual(ids(run("push", TOP, { flat: true, elbow: 114, line: 0 }, 4).w), ["short"]);
  assert.ok(ids(run("push", { ...TOP, line: 34 }, { flat: true, elbow: 78, line: 34 }, 3).w).includes("sag"));
  assert.ok(ids(run("push", { flat: true, elbow: 148, line: 0 }, { flat: true, elbow: 78, line: 0 }, 3).w).includes("lock"));
  assert.equal(run("push", STAND, { elbow: 70 }, 3).w.reps.length, 0, "bending your arms while standing isn't a push-up");
});
test("curls: a clean one, a swung one and a half one", () => {
  const LOW: Pose = { elbow: 165, arm: 6, lean: 2 };
  assert.deepEqual(ids(run("curl", LOW, { elbow: 42, arm: 12, lean: 2 }, 4).w), []);
  assert.ok(ids(run("curl", LOW, { elbow: 42, arm: 12, lean: -18 }, 4).w).includes("swing"));
  assert.ok(ids(run("curl", LOW, { elbow: 88, arm: 12, lean: 2 }, 4).w).includes("short"));
});
test("a press only counts with the hands above the elbows", () => {
  const RACK: Pose = { arm: 50, elbow: 50, lean: 2 }, w = run("press", RACK, { arm: 172, elbow: 174, lean: 2 }, 4).w;
  assert.equal(w.reps.length, 4); assert.deepEqual(ids(w), []);
  assert.equal(run("press", RACK, { arm: 5, elbow: 170, lean: 2 }, 4).w.reps.length, 0, "putting the weight down isn't a press");
  assert.ok(ids(run("press", RACK, { arm: 172, elbow: 174, lean: -24 }, 3).w).includes("back"));
});
test("a hinge isn't a squat", () => {
  const good = run("hinge", STAND, { knee: 155, shin: 4, lean: 78 }, 4).w; assert.equal(good.reps.length, 4); assert.deepEqual(ids(good), []);
  assert.ok(ids(run("hinge", STAND, { knee: 90, shin: 25, lean: 35 }, 3).w).includes("squat"));
});
test("a plank is timed while it's a plank", () => {
  const w = new Watcher(formMove("plank")!); let t = 0; const go = (p: Pose, ms: number) => { for (let e = 0; e < ms; e += 33) { t += 33; w.push(pose(p), ASPECT, t); } };
  go(STAND, 1000); assert.equal(w.held, 0); go({ flat: true, elbow: 172, line: 0 }, 5000); assert.ok(Math.abs(w.held - 5000) < 300, String(w.held));
  go({ flat: true, elbow: 172, line: 40 }, 3000); assert.ok(w.held < 5400); assert.ok(w.off.sag >= 2);
});
test("it says what it needs when it can't see", () => {
  const w = new Watcher(formMove("squat")!);
  assert.match(w.push(null, ASPECT, 1).hint, /Step into/);
  const cut = pose(STAND); for (const i of [27, 28]) cut[i] = { ...cut[i], visibility: 0.1 };
  assert.match(w.push(cut, ASPECT, 40).hint, /Can't see your feet/);
  assert.match(w.push(pose({ ...STAND, square: 0.9 }), ASPECT, 3000).hint, /side-on/);
});
test("a picture it can't read doesn't stop the set", () => {
  const { w, t } = run("squat", STAND, DEEP, 2), at = pose(STAND); w.push(at, ASPECT, t + 33);
  assert.equal(w.push(null, ASPECT, t + 80).hint, ""); assert.equal(w.push(null, ASPECT, t + 500).on, true); assert.match(w.push(null, ASPECT, t + 1200).hint, /Step into/);
  assert.equal(run("squat", STAND, DEEP, 2, { w, t: t + 1300 }).w.reps.length, 4);
});
test("slowing down is measured on the way up", () => {
  const a = run("squat", STAND, DEEP, 4), b = run("squat", STAND, DEEP, 1, { up: 1900, w: a.w, t: a.t });
  assert.ok(reviewOf(b.w.move, b.w.reps).slower! > 0.6);
});
test("every move logs as a lift the log knows, and says what it can't see", () => {
  for (const m of FORM) { for (const l of m.lifts) assert.ok(liftNamed(l), l); assert.ok(m.unseen && m.stand); assert.equal(new Set(m.checks.map((c) => c.id)).size, m.checks.length); }
  assert.equal(formFor("romanian deadlift")?.id, "hinge"); assert.equal(formFor("Leg press"), undefined);
  assert.equal(sayReps([3], 5), "Rep 3"); assert.equal(sayReps([1, 2, 4], 5), "Reps 1, 2 and 4"); assert.equal(sayReps([1, 2], 2), "Every rep");
});
