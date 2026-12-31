import test from "node:test";
import assert from "node:assert/strict";
import { LAYERS, mixFromWords, NAMES, READY, readSound, readTube, sayMix, shadeName, tidyKept, tidyMix, type Mix } from "@/core/sound";
import { LOOPS, loudness, render, shadeOf } from "@/core/sound/synth";
import { deal, fromName, readTags, step } from "@/core/sound/tags";
import { readCommand } from "@/lib/command";

/** How much is left above a pitch, against the whole: a one-pole split. */
const treble = (x: Float32Array, rate: number, hz: number) => { const k = 1 - Math.exp((-2 * Math.PI * hz) / rate); let low = 0, hi = 0, all = 0; for (const v of x) { low += k * (v - low); hi += (v - low) ** 2; all += v * v; } return hi / all; };

test("every loop is sound: finite, inside the limits, about as loud as the rest, and joined without a click", () => {
  for (const id of LOOPS) {
    const { data, rate } = render(id, 7);
    for (const c of data) {
      let top = 0, jump = 0; for (let i = 0; i < c.length; i++) { const v = c[i]; if (!Number.isFinite(v)) assert.fail(`${id} is broken at ${i}`); top = Math.max(top, Math.abs(v)); if (i) jump = Math.max(jump, Math.abs(v - c[i - 1])); }
      assert.ok(top > 0.02 && top <= 1, `${id} peaks at ${top}`);
      assert.ok(Math.abs(c[0] - c[c.length - 1]) <= jump * 1.01 + 1e-6, `${id} clicks where it joins`);
    }
    const l = loudness(data[0], rate); assert.ok(l > 0.01 && l < 0.06, `${id} is ${l} loud`);
  }
});

test("light to dark takes the treble out, step by step", () => {
  const t = (["white", "pink", "brown", "dark"] as const).map((id) => { const l = render(id, 3); return treble(l.data[0], l.rate, 1000); });
  assert.ok(t[0] > t[1] && t[1] > t[2] && t[2] > t[3], t.join(" "));
  for (let s = 0; s <= 1.0001; s += 0.05) { const g = shadeOf(s), p = g.reduce((a, v) => a + v * v, 0); assert.ok(Math.abs(p - 1) < 0.02, `power at ${s} is ${p}`); }
  assert.deepEqual([0, 0.33, 0.67, 1].map(shadeName), ["Light", "Light brown", "Brown", "Dark"]);
});

test("a sound is asked for in words, and a song is not one", () => {
  const plays = (s: string) => { const a = readSound(s); return a?.do === "play" ? Object.keys(a.mix.layers).sort().join(" ") : a?.do ?? null; };
  assert.equal(plays("play brown noise"), "noise");
  assert.equal(plays("play rain and distant thunder"), "rain thunder");
  assert.equal(plays("play fan noise"), "fan");
  assert.equal(plays("stop the rain"), "stop");
  assert.deepEqual(readSound("sound off in 30"), { do: "sleep", minutes: 30 });
  for (const s of ["play purple rain by prince", "play my focus playlist", "rain tomorrow?", "stop"]) assert.equal(readSound(s), null, s);
  const dark = readSound("play dark noise"), light = readSound("play light brown noise");
  assert.ok(dark?.do === "play" && shadeName(dark.mix.shade) === "Dark"); assert.ok(light?.do === "play" && shadeName(light.mix.shade) === "Light brown");
  assert.equal(readCommand("play brown noise", "Asia/Kolkata")?.kind, "sound");
  assert.equal(readCommand("remind me to play rain sounds at 9pm", "Asia/Kolkata")?.kind, "remind");
});

test("the mixes that come with it are whole, and what comes back from outside is made so", () => {
  for (const m of READY) { assert.deepEqual(tidyMix(m), m, m.name); assert.ok(sayMix(m) !== "nothing on", m.name); }
  assert.equal(new Set(READY.map((m) => m.name)).size, READY.length);
  for (const id of LAYERS) assert.ok(NAMES[id]);
  const odd = tidyMix({ name: 5, shade: 9, layers: { rain: { level: "x" }, drums: { level: 1 } }, eq: [99, "a"], width: -3 }) as Mix;
  assert.ok(odd.shade <= 1 && odd.width >= 0 && odd.eq.length === 5 && odd.eq.every((v) => Math.abs(v) <= 12)); assert.ok(!("drums" in odd.layers));
  const k = tidyKept({ mixes: "no", stations: [{ id: "a", name: "A", url: "http://plain.example/x" }, { id: "b", name: "B", url: "javascript:alert(1)" }], tubes: [{ id: "<script>", name: "x" }] });
  assert.deepEqual(k, { mixes: [], stations: [], tubes: [] }, "only an https station and a real video are kept");
  assert.equal(mixFromWords("quarterly accounts"), null);
});

test("a YouTube address is read, and anything else is not", () => {
  assert.equal(readTube("https://youtu.be/jfKfPfyJRdk?si=x")?.id, "jfKfPfyJRdk");
  assert.equal(readTube("youtube.com/live/jfKfPfyJRdk")?.id, "jfKfPfyJRdk");
  assert.equal(readTube("https://evil.example/watch?v=jfKfPfyJRdk"), null);
});

const frame = (id: string, body: number[]) => [...id].map((c) => c.charCodeAt(0)).concat([0, 0, body.length >> 8, body.length & 255, 0, 0], body);
const words = (s: string, how = 3) => [how, ...new TextEncoder().encode(s)];
const file = (...f: number[][]) => { const b = f.flat(), n = b.length; return new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, n >> 7, n & 127, ...b, ...Array(30).fill(0)]); };
test("a song's own name for itself is read out of the file", () => {
  const t = readTags(file(frame("TIT2", words("दम मारो दम")), frame("TPE1", [1, 0xff, 0xfe, 65, 0, 115, 0, 104, 0, 97, 0]), frame("APIC", [0, ...new TextEncoder().encode("image/png"), 0, 3, 0, 1, 2, 3])));
  assert.equal(t.title, "दम मारो दम"); assert.equal(t.artist, "Asha"); assert.deepEqual([...t.cover!.data], [1, 2, 3]);
  assert.deepEqual(readTags(new Uint8Array(50)), {});
  assert.deepEqual(readTags(file(frame("TIT2", words("Cut short"))).slice(0, 22)), {}, "a file cut short is not read past its end");
  assert.deepEqual(fromName("03 - Asha Bhosle - Dum Maro Dum.mp3"), { artist: "Asha Bhosle", title: "Dum Maro Dum" });
  assert.equal(fromName("1999.mp3").title, "1999");
});

test("the queue ends, goes round, and is dealt without losing a song", () => {
  assert.equal(step(["a", "b"], "b", 1, false), null); assert.equal(step(["a", "b"], "b", 1, true), "a"); assert.equal(step(["a", "b"], "a", -1, true), "b"); assert.equal(step([], "a", 1, true), null);
  const d = deal(["a", "b", "c", "d"], "c"); assert.equal(d[0], "c"); assert.deepEqual([...d].sort(), ["a", "b", "c", "d"]);
});
