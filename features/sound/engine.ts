import { BANDS, type LayerId, type Mix } from "@/core/sound";
import { render, shadeOf, type Loop, type LoopId } from "@/core/sound/synth";

/**
 * The mixing desk. One for the whole app, so it plays on from page to page.
 *
 * It has a clock of its own, apart from the one the clicks and ticks use: long
 * buffers cost less battery, and nobody hears a tenth of a second here.
 */
const NOISE: LoopId[] = ["white", "pink", "brown", "dark"];
interface Strip { srcs: AudioBufferSourceNode[]; tints: GainNode[]; tone: BiquadFilterNode; drift: GainNode; swing: GainNode[]; pan: StereoPannerNode; level: GainNode; more: AudioScheduledSourceNode[] }

let ctx: AudioContext | null = null, into: GainNode, fade: GainNode, vol: GainNode, bands: BiquadFilterNode[] = [], sides: GainNode[] = [], ear: AnalyserNode;
const strips = new Map<LayerId, Strip>(), coming = new Set<LayerId>(), loops = new Map<LoopId, Promise<AudioBuffer>>();
let want: Mix | null = null, volume = 0.7, rest = 0, held = false, turn = 0;

let worker: Worker | null | undefined; const asked = new Map<LoopId, (l: Loop) => void>();
function make(id: LoopId): Promise<Loop> {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL("./loops.worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<Loop & { id: LoopId }>) => { asked.get(e.data.id)?.(e.data); asked.delete(e.data.id); };
      worker.onerror = () => { worker = null; for (const [k, ok] of asked) ok(render(k)); asked.clear(); };
    } catch { worker = null; }
  }
  return new Promise((ok) => { if (worker) { asked.set(id, ok); worker.postMessage(id); } else setTimeout(() => ok(render(id)), 0); });
}
const loop = (a: AudioContext, id: LoopId) => {
  let p = loops.get(id);
  if (!p) { p = make(id).then((l) => { const b = a.createBuffer(2, l.data[0].length, l.rate); l.data.forEach((d, i) => b.copyToChannel(d as Float32Array<ArrayBuffer>, i)); return b; }); loops.set(id, p); }
  return p;
};

function open(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof AudioContext === "undefined") return null;
  const a = (ctx = new AudioContext({ latencyHint: "playback" })), g = (v = 1) => { const n = a.createGain(); n.gain.value = v; return n; };
  // A phone otherwise treats this as a ringtone: silent with the switch down.
  try { const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (s) s.type = "playback"; } catch { /* only Safari has it */ }
  into = g(); fade = g(0); vol = g(0);
  bands = BANDS.map(([, hz], i) => { const f = a.createBiquadFilter(); f.type = i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking"; f.frequency.value = hz; f.Q.value = 0.8; return f; });
  const split = a.createChannelSplitter(2), join = a.createChannelMerger(2);
  into.channelCount = 2; into.channelCountMode = "explicit";
  [into, ...bands].reduce<AudioNode>((from, to) => (from === to ? to : from.connect(to)), into).connect(split);
  sides = [0, 1, 2, 3].map(() => g());
  // Each ear gets its own side, and as much of the other's as the width leaves over.
  split.connect(sides[0], 0); split.connect(sides[1], 1); split.connect(sides[2], 0); split.connect(sides[3], 1);
  sides[0].connect(join, 0, 0); sides[1].connect(join, 0, 0); sides[2].connect(join, 0, 1); sides[3].connect(join, 0, 1);
  const cap = a.createDynamicsCompressor(); cap.threshold.value = -5; cap.knee.value = 4; cap.ratio.value = 20; cap.attack.value = 0.004; cap.release.value = 0.3;
  ear = a.createAnalyser(); ear.fftSize = 4096; ear.smoothingTimeConstant = 0.82;
  // What is made here goes through its own faders. Songs join after them, for the tone and the width only.
  fade.connect(vol).connect(into); join.connect(ear); ear.connect(cap).connect(a.destination);
  return a;
}

const ease = (p: AudioParam, v: number, secs = 0.12) => { if (ctx) p.setTargetAtTime(v, ctx.currentTime, secs); };
const loud = (level: number) => level * level * 2.4;
const hz = (tone: number) => 190 * Math.pow(100, tone), rate = (pace: number) => Math.pow(2, (pace - 0.5) * 1.7);

async function build(a: AudioContext, id: LayerId) {
  if (strips.has(id) || coming.has(id)) return;
  coming.add(id);
  const ids = id === "noise" ? NOISE : [id as LoopId], bufs = await Promise.all(ids.map((k) => loop(a, k)));
  coming.delete(id);
  // It may have been switched off while it was being made.
  if (!want?.layers[id]) return;
  const tone = a.createBiquadFilter(), drift = a.createGain(), pan = a.createStereoPanner(), level = a.createGain(); tone.type = "lowpass"; tone.Q.value = 0.4; level.gain.value = 0;
  const tints: GainNode[] = [], srcs: AudioBufferSourceNode[] = [];
  const start = (b: AudioBuffer, to: AudioNode, off: number) => { const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.detune.value = off; s.connect(to); s.start(0, Math.random() * b.duration); srcs.push(s); };
  if (id === "noise") bufs.forEach((b) => { const t = a.createGain(); t.gain.value = 0; t.connect(tone); tints.push(t); start(b, t, 0); });
  // Twice over at two speeds: the pattern takes many minutes to come round again.
  else if (id === "train" || id === "pad" || id === "fan") start(bufs[0], tone, 0);
  else { const t = a.createGain(); t.gain.value = 0.72; t.connect(tone); start(bufs[0], t, 0); start(bufs[0], t, -260); }
  const swing: GainNode[] = [], more: AudioScheduledSourceNode[] = [];
  for (const f of [0.021 + Math.random() * 0.02, 0.053 + Math.random() * 0.03]) { const o = a.createOscillator(), m = a.createGain(); o.frequency.value = f; m.gain.value = 0; o.connect(m).connect(drift.gain); o.start(); swing.push(m); more.push(o); }
  tone.connect(drift).connect(pan).connect(level).connect(fade);
  strips.set(id, { srcs, tints, tone, drift, swing, pan, level, more });
  apply(want, 0.5);
}
function drop(id: LayerId) {
  const s = strips.get(id); if (!s || !ctx) return;
  strips.delete(id); ease(s.level.gain, 0, 0.35);
  setTimeout(() => { for (const n of [...s.srcs, ...s.more]) n.stop(); s.level.disconnect(); }, 2200);
}

function apply(m: Mix, secs = 0.12) {
  if (!ctx) return;
  const tint = shadeOf(m.shade);
  for (const [id, s] of strips) {
    const l = m.layers[id]; if (!l) continue;
    s.tints.forEach((t, i) => ease(t.gain, tint[i], secs));
    ease(s.level.gain, loud(l.level), secs); ease(s.tone.frequency, Math.min(hz(l.tone), ctx.sampleRate * 0.45), secs); ease(s.pan.pan, l.side * 2 - 1, secs);
    ease(s.drift.gain, 1 - l.drift * 0.45, secs); for (const g of s.swing) ease(g.gain, l.drift * 0.27, secs);
    for (const n of s.srcs) ease(n.playbackRate, rate(l.pace), secs);
  }
  bands.forEach((b, i) => ease(b.gain, m.eq[i] ?? 0, secs));
  const own = (1 + m.width) / 2; sides.forEach((g, i) => ease(g.gain, i === 0 || i === 3 ? own : 1 - own, secs));
}

const mix_ = {
  /** Everything as the mix has it. Safe to call on every move of a slider. */
  set(m: Mix) {
    want = m; const a = ctx; if (!a) return; if (!rest) { apply(m); return; }
    for (const id of [...strips.keys()]) if (!m.layers[id]) drop(id);
    for (const id of Object.keys(m.layers) as LayerId[]) void build(a, id);
    apply(m);
  },
  /** Has to be called from a press the first time: a browser plays nothing before one. */
  async play(m: Mix): Promise<boolean> {
    const a = open(); if (!a) return false;
    rest = 1; want = m; const mine = ++turn;
    await a.resume().catch(() => {});
    if (mine !== turn) return true;
    mix_.set(m); mix_.volume(volume); hush(1, 0.5);
    return a.state === "running";
  },
  stop(secs = 0.5) {
    const a = ctx; if (!a || !rest) return; const mine = ++turn; hush(0, secs / 4);
    setTimeout(() => { if (mine === turn) { rest = 0; for (const id of [...strips.keys()]) drop(id); setTimeout(() => { if (mine === turn && !held) void a.suspend(); }, 2400); } }, secs * 1000);
  },
  /** Down to nothing over so many seconds, for falling asleep to. */
  sink(secs: number) { if (!ctx || !rest) return; const p = fade.gain, t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + Math.max(0.1, secs)); },
  volume(v: number) { volume = v; if (ctx) ease(vol.gain, v * v * 1.6); },
  wake() { if (ctx && (rest || held) && ctx.state !== "running") void ctx.resume().catch(() => {}); },
  rise() { hush(1, 0.4); },
  /** The player's own songs, through the same tone controls. */
  route(el: HTMLMediaElement) { const a = open(); if (!a) return; void a.resume(); const s = a.createMediaElementSource(el), g = a.createGain(); s.connect(g).connect(into); },
  /** While a song is on the desk is kept awake, whatever else has stopped. */
  hold(on: boolean) { held = on; if (on) { const a = open(); void a?.resume().catch(() => {}); if (want) apply(want); } else if (ctx && !rest) void ctx.suspend(); },
  get ear() { return ctx && ear; },
  get live() { return rest > 0; },
  /** For looking at while testing: what is on the desk. */
  get strips() { return [...strips.keys()]; },
};
const hush = (to: number, secs: number) => { if (!ctx) return; const p = fade.gain, t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(to, t, secs); };
export { mix_ as desk };
