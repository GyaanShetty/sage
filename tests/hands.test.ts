import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Press, Reader, shapeOf, Steady, type Pt } from "@/features/gestures/read";
import { ENGINE } from "@/features/gestures/hands";
import { handAway, layout, onScreen, PANELS, tidyPlaces } from "@/features/space/view";
import { spotAt } from "@/features/space/pen";
import { pairLink, pairSecret } from "@/core/health/pair";
import { sayWeek, trend, week } from "@/core/fitness/plan";
import { SECURITY_HEADERS } from "@/lib/security";

/** A hand seen flat, fingers up, in a square picture. `out` says which fingers are straight, `gap` parts the thumb and index tips. */
function hand({ out = [true, true, true, true, true], gap = null as number | null, size = 0.3, at = [0.5, 0.6] } = {}): Pt[] {
  const p: [number, number][] = [[0, 0], [-0.25, -0.2], [-0.45, -0.4], [-0.6, -0.55], [-0.75, -0.7]];
  if (!out[0]) { p[3] = [-0.3, -0.6]; p[4] = [-0.05, -0.65]; }
  [-0.3, 0, 0.22, 0.42].forEach((x, i) => { const y = i === 3 ? -0.85 : -1; p.push([x, y]); if (out[i + 1]) p.push([x, y - 0.4], [x, y - 0.65], [x, y - 0.85]); else p.push([x, y - 0.35], [x, y - 0.05], [x, y + 0.3]); });
  if (gap !== null) { p[8] = [-0.35, -1.35]; p[4] = [-0.35 - gap, -1.35]; }
  return p.map(([x, y]) => ({ x: at[0] + x * size, y: at[1] + y * size, z: 0 }));
}

test("a pinch reads the same near and far", () => {
  for (const size of [0.08, 0.2, 0.45]) {
    const r = new Reader();
    assert.equal(r.read([{ pts: hand({ gap: 0.15, size }), side: "Right" }], 1, 0, false)[0].pinch, true, `held at ${size}`);
    assert.equal(new Reader().read([{ pts: hand({ gap: 0.7, size }), side: "Right" }], 1, 0, false)[0].pinch, false, `open at ${size}`);
  }
});

test("a pinch lets go at a wider gap than it began, so it can't flicker", () => {
  const r = new Reader(), is = (gap: number, t: number) => r.read([{ pts: hand({ gap }), side: "Right" }], 1, t, false)[0].pinch;
  assert.deepEqual([is(0.38, 0), is(0.2, 33), is(0.38, 66), is(0.55, 99), is(0.38, 132)], [false, true, true, false, false]);
});

test("poses are told apart, and a fist is not a pinch", () => {
  const s = (o: boolean[], gap: number | null = null) => shapeOf(hand({ out: o, gap }), 1);
  assert.equal(s([false, true, false, false, false]).point, true);
  assert.equal(s([true, true, true, true, true]).point, false);
  assert.equal(s([false, false, false, false, false]).fist, true);
  assert.equal(s([true, false, false, false, true]).shaka, true);
  assert.equal(s([true, true, true, true, true], 0.1).ok, true);
  assert.equal(new Reader().read([{ pts: hand({ out: [false, false, false, false, false] }), side: "Left" }], 1, 0, false)[0].pinch, false);
});

test("two hands both called right are still two hands, and a tiny one far off is ignored", () => {
  const two = new Reader().read([{ pts: hand({ at: [0.3, 0.6] }), side: "Right" }, { pts: hand({ at: [0.7, 0.6] }), side: "Right" }], 1, 0, false);
  assert.deepEqual(two.map((h) => h.side), ["Right", "Left"]);
  assert.equal(new Reader().read([{ pts: hand({ size: 0.03 }), side: "Right" }], 1, 0, false).length, 0);
  // A camera facing you is a mirror.
  assert.ok(new Reader().read([{ pts: hand({ at: [0.2, 0.6] }), side: "Right" }], 1, 0, true)[0].aim.x > 0.7);
});

test("smoothing takes out the shake and still keeps up", () => {
  const f = new Steady(); let min = 1, max = 0;
  for (let i = 0; i < 90; i++) { const v = f.next(0.5 + (i % 2 ? 0.004 : -0.004), i * 33); if (i > 30) { min = Math.min(min, v); max = Math.max(max, v); } }
  assert.ok(max - min < 0.004, `shook by ${max - min}`);
  let v = 0; for (let i = 90; i < 100; i++) v = f.next(0.9, i * 33);
  assert.ok(Math.abs(v - 0.9) < 0.04, `still at ${v}`);
});

test("a press lands where it was aimed, and moving first makes it a drag", () => {
  const p = new Press(20); p.step({ x: 100, y: 100 }, false, 0); p.step({ x: 100, y: 100 }, false, 60); p.step({ x: 104, y: 112 }, false, 130);
  assert.equal(p.step({ x: 106, y: 116 }, true, 160).did, "down");
  assert.equal(p.step({ x: 108, y: 118 }, true, 200).did, "held");
  const tap = p.step({ x: 108, y: 118 }, false, 240); assert.equal(tap.did, "tap"); assert.deepEqual(tap.from, { x: 100, y: 100 });
  p.step({ x: 100, y: 100 }, true, 300); p.step({ x: 100, y: 140 }, true, 330);
  const d = p.step({ x: 100, y: 150 }, true, 360); assert.equal(d.did, "drag"); assert.equal(d.dy, 10);
  assert.equal(p.step({ x: 100, y: 150 }, false, 390).did, "drop");
  // A hand that leaves while holding lets go rather than pressing.
  p.step({ x: 1, y: 1 }, true, 500); assert.equal(p.step(null, false, 530).did, "none"); assert.equal(p.down, false);
});

test("the tracker's two halves are the same version, and the browser is let through", () => {
  const pkg = JSON.parse(readFileSync("node_modules/@mediapipe/tasks-vision/package.json", "utf8")) as { version: string };
  assert.equal(ENGINE, pkg.version);
  const csp = SECURITY_HEADERS.find((h) => h.key === "Content-Security-Policy")!.value, perms = SECURITY_HEADERS.find((h) => h.key === "Permissions-Policy")!.value;
  assert.match(csp, /cdn\.jsdelivr\.net/); assert.match(csp, /wasm-unsafe-eval/);
  for (const p of ["camera", "gyroscope", "accelerometer", "xr-spatial-tracking"]) assert.match(perms, new RegExp(`(^|[ ,])${p}=\\(self\\)`));
});

test("hand control: the cursor can't hit itself, and a failure is said and leaves the switch alone", () => {
  assert.match(readFileSync("features/gestures/gestures.css", "utf8"), /\.gn-cursor \{[^}]*pointer-events: none/);
  const src = readFileSync("features/gestures/gesture-nav.tsx", "utf8");
  assert.match(src, /DWELL_MS/); assert.match(src, /say\("failed"\)/);
  // The only thing that switches it off is the button that says so.
  assert.equal(src.split("setGestureNav(false)").length, 2); assert.match(src, /setGestureNav\(false\)\} aria-label="Switch hand control off"/);
});

test("Space: the picture lines up with the screen, and a nearer hand reads as nearer", () => {
  const pic = { w: 1280, h: 720 };
  assert.deepEqual(onScreen(0.5, 0.5, pic, { w: 400, h: 800 }), { x: 0, y: -0 });
  assert.ok(Math.abs(onScreen(1, 0, pic, { w: 1280, h: 720 }).x - 1) < 1e-9);
  assert.ok(onScreen(1, 0, pic, { w: 400, h: 800 }).x > 3, "the sides are cut off on an upright phone");
  const far = handAway(0.12, pic, pic, 50), near = handAway(0.3, pic, pic, 50); assert.ok(near < far && near > 0.25 && far < 1);
});

test("Space: every panel has a place, and a broken memory of them is dropped", () => {
  for (const wide of [true, false]) for (const { id } of PANELS) assert.ok(layout(wide)[id].size > 0);
  assert.deepEqual(tidyPlaces({ today: { turn: 5, up: 0, away: 1, size: 1 }, water: { turn: "x" }, tasks: { turn: 0, up: 99, away: 1, size: 1 }, nope: 1 }), { today: { turn: 5, up: 0, away: 1, size: 1 } });
  assert.deepEqual(tidyPlaces(null), {});
  assert.equal(spotAt([{ id: "a", x: 10, y: 10, w: 20, h: 20 }], 15, 15), "a"); assert.equal(spotAt([{ id: "a", x: 10, y: 10, w: 20, h: 20 }], 40, 15), null);
});

test("the pairing link keeps what is private behind the #", () => {
  const secret = pairSecret(), url = "https://example.com/api/webhook/health?k=a+b&c=1", link = pairLink(url, secret), [page, hash] = link.split("#");
  assert.match(secret, /^[0-9a-f]{64}$/); assert.notEqual(secret, pairSecret());
  assert.ok(!page.includes("example.com")); assert.ok(!hash.includes("+"));
  const got = Object.fromEntries(hash.split("&").map((x) => x.split("=").map(decodeURIComponent)));
  assert.deepEqual(got, { v: "1", url, secret, name: "SAGE", sources: "health_connect" });
});

test("Fitness holds up when its figures are in hand before the logs are", () => {
  // Space asks for the same figures, so opening Fitness after it drew them before the gym log had landed, and the page stopped.
  assert.equal(sayWeek([], ""), "Nothing trained in the last seven days.");
  assert.ok(week([], "").every((w) => w.sets === 0)); assert.equal(trend([], "", "chest").length, 10);
  assert.match(readFileSync("features/fitness/food.tsx", "utf8"), /fit\.today \|\| tzDay\(\)/);
});
