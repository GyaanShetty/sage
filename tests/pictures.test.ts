import test from "node:test";
import assert from "node:assert/strict";
import { away, looksLike, pictures, TASTE, tasteFrom, type Known } from "@/features/day/pictures";
import { readFileSync } from "node:fs";
import { MARK_PATH } from "@/features/glyphs/mark-shape";
import type { Slot } from "@/core/life";
import { along, distances, keyOf, relief } from "@/features/glyphs/shapes";

const slot = (at: string, text: string, more: Partial<Slot> = {}): Slot => ({ at, hour: Number(at.slice(0, 2)) || 0, text, area: "work" as Slot["area"], past: false, ...more });
const day = (k: Partial<Known> = {}): Known => ({ date: "Thursday 31 December", hm: "16:09", slots: [], late: 0, ...k });

test("a thing on the list is drawn as what it is", () => {
  assert.equal(looksLike("Run at the lake"), "horse");
  assert.equal(looksLike("Gym, legs"), "dumbbell");
  assert.equal(looksLike("Lunch with Asha"), "cup");
  assert.equal(looksLike("DBMS lab"), "eye");
  assert.equal(looksLike("Train to Delhi"), null, "a train is not training");
  assert.equal(looksLike("Pay the brunt of it"), null, "only whole words count");
});

test("the next thing leads when it is close, and the day does when it isn't", () => {
  const soon = pictures(day({ slots: [slot("14:00", "Lunch", { past: true }), slot("18:30", "Evening run")] }));
  assert.equal(soon[0].id, "horse");
  assert.equal(soon[0].say, "Evening run at 18:30, in 2 h 21 min.");
  assert.equal(soon[1].say, "Thursday 31 December. Two things today, one done.");
  const later = pictures(day({ hm: "09:00", slots: [slot("18:30", "Dentist.")] }));
  assert.deepEqual(later.slice(0, 2).map((p) => p.id), ["head", "time"]);
  assert.equal(later[1].text, "18:30", "with no picture of its own, it is its time");
  assert.equal(later[1].say, "Dentist at 18:30, in 9 h 30 min.");
});

test("a task ticked off early is not what comes next", () => {
  const p = pictures(day({ slots: [slot("17:00", "Gym", { task: "a", done: true }), slot("18:00", "Dinner", { task: "b", done: false })] }));
  assert.equal(p[0].say, "Dinner at 18:00, in 1 h 51 min.");
});

test("nothing is said about what hasn't been read", () => {
  const p = pictures(day({ slots: null }));
  assert.deepEqual(p.map((x) => x.id), ["head", "time"]);
  assert.equal(p[0].say, "Thursday 31 December.");
  assert.match(pictures(day({ slots: null, failed: true }))[0].say, /could not be read/);
});

test("rain is shown when it is raining or will", () => {
  const sky = (code: number, next: number[]) => pictures(day({ sky: { temp: 21, code, label: "Rain", hourly: { code: next } } })).find((p) => p.id === "rain")?.say;
  assert.equal(sky(3, [3, 3, 3, 61]), "Rain from about 19:00.");
  assert.equal(sky(63, [63]), "Rain now, 21°.");
  assert.equal(sky(3, [3, 3]), undefined);
  assert.equal(sky(71, [73]), undefined, "snow is not rain");
  assert.equal(pictures(day({ hm: "22:30", sky: { temp: 21, code: 3, label: "", hourly: { code: [3, 3, 3, 80] } } })).find((p) => p.id === "rain")?.say, "Rain from about 01:00.");
});

test("each picture is up once, and every one says why", () => {
  const p = pictures(day({ slots: [slot("16:30", "Gym")], sets: 12, floor: { date: "2026-12-24", total: 2981, up: 1017, down: 1881, flat: 83, avg: 0 } }));
  assert.equal(new Set(p.map((x) => x.id)).size, p.length);
  assert.equal(p[0].say, "Gym at 16:30, in 21 min.");
  assert.equal(p.find((x) => x.id === "market")?.say, "1,017 of 2,981 NSE companies rose on 24 December.");
  assert.ok(p.every((x) => x.say.length > 3));
  assert.equal(away(0), "now"); assert.equal(away(60), "in 1 h");
});

test("what was chosen is kept, and a broken choice is dropped", () => {
  assert.deepEqual(tasteFrom(null), TASTE);
  assert.deepEqual(tasteFrom("{nope"), TASTE);
  assert.deepEqual(tasteFrom('{"pick":"globe","cell":900,"hold":"yes"}'), TASTE);
  assert.equal(tasteFrom('{"pick":"word","word":"  "}').pick, null, "a word with nothing in it is no word");
  assert.deepEqual(tasteFrom('{"pick":"word","word":"GOODMORNINGALL","cell":9,"hold":true}'), { pick: "word", word: "GOODMORNINGA", cell: 9, hold: true });
});

test("the line through the squares visits each once and never jumps", () => {
  const at = new Map<number, [number, number]>();
  for (let x = 0; x < 512; x++) for (let y = 0; y < 512; y++) at.set(along(x, y), [x, y]);
  assert.equal(at.size, 512 * 512);
  for (let i = 1; i < at.size; i++) { const [a, b] = at.get(i - 1)!, [c, d] = at.get(i)!; if (Math.abs(a - c) + Math.abs(b - d) !== 1) assert.fail(`jumps at ${i}`); }
});

test("an outline knows inside from outside", () => {
  const n = 40, ink = new Uint8ClampedArray(n * n * 4);
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) ink[(y * n + x) * 4 + 3] = 255;
  const d = distances(ink, n, n);
  assert.ok(d[20 * n + 20] > 6, "the middle is deep"); assert.ok(d[2 * n + 2] < -6, "the corner is far out");
  const flat = relief(new Float32Array(32 * 42).fill(0.5), 32, 42);
  assert.ok(flat.every(Number.isFinite));
  assert.notEqual(keyOf({ id: "time", text: "16:09" }), keyOf({ id: "time", text: "16:10" }));
});

test("the icons are made from the mark the app draws", () => {
  const m = readFileSync("scripts/make-icons.mjs", "utf8").match(/const MARK = `([^`]+)`/);
  const flat = (d: string) => d.trim().replace(/\s+/g, " ");
  assert.equal(flat(m![1]), flat(MARK_PATH));
});
