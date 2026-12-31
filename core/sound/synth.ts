/**
 * The sounds, worked out sample by sample.
 *
 * No recordings: each is a loop of noise, taps and tones made on the device in
 * a fraction of a second. A loop's end runs into its own beginning, so there
 * is no click and no gap. The same seed gives the same loop.
 */
export const LAYERS = ["noise", "rain", "thunder", "sea", "wind", "stream", "fire", "night", "fan", "train", "vinyl", "pad"] as const;
export type LayerId = (typeof LAYERS)[number];
/** What is actually rendered: the noise is four colours the shade moves between. */
export type LoopId = "white" | "pink" | "brown" | "dark" | Exclude<LayerId, "noise">;
export const LOOPS = ["white", "pink", "brown", "dark", ...LAYERS.slice(1)] as LoopId[];

type Rand = () => number;
type Pair = [Float32Array, Float32Array];
export interface Loop { rate: number; data: Pair }

/** Seconds, and samples a second. What has no high end is not paid for. */
const SIZE: Record<LoopId, [secs: number, rate: number]> = {
  white: [11, 32000], pink: [13, 32000], brown: [17, 24000], dark: [19, 12000],
  rain: [14, 32000], thunder: [43, 12000], sea: [34, 24000], wind: [31, 16000], stream: [13, 32000], fire: [19, 32000],
  night: [18, 24000], fan: [10, 12000], train: [16, 16000], vinyl: [18, 32000], pad: [48, 16000],
};

function rand(seed: number): Rand {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const white = (n: number, r: Rand) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; };
/** Falls three decibels an octave. Paul Kellet's filter. */
function pink(n: number, r: Rand) {
  const a = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    a[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return a;
}
/** Falls six. The leak keeps it from wandering off, and sits under what can be heard. */
function brown(n: number, r: Rand, rate: number) {
  const a = new Float32Array(n), leak = Math.exp((-2 * Math.PI * 30) / rate); let y = 0;
  for (let i = 0; i < n; i++) { y = y * leak + (r() * 2 - 1) * 0.05; a[i] = y; }
  return a;
}

/** One pass of a two-pole filter, in place. */
function filter(a: Float32Array, rate: number, kind: "low" | "high" | "band", hz: number, q = 0.707) {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b1 = kind === "low" ? 1 - c : kind === "high" ? -(1 + c) : 0, b0 = kind === "band" ? al : Math.abs(b1) / 2, b2 = kind === "band" ? -al : b0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y; }
  return a;
}

/** Longer than it needs to be, and the spare end laid over the beginning. */
function looped(n: number, rate: number, make: (n: number) => Float32Array): Float32Array {
  const lap = Math.floor(rate * 0.6), a = make(n + lap), out = a.slice(0, n);
  for (let i = 0; i < lap; i++) { const k = (i / lap) * (Math.PI / 2); out[i] = a[i] * Math.sin(k) + a[n + i] * Math.cos(k); }
  return out;
}

const TAU = Math.PI * 2;
/** Up and down again over the loop, never the same way twice inside it. Between nought and one. */
const wander = (n: number, parts: [times: number, much: number, at: number][]) => {
  const all = parts.reduce((s, p) => s + p[1], 0);
  return (i: number) => parts.reduce((s, [t, m, at]) => s + m * (0.5 + 0.5 * Math.sin(TAU * ((i / n) * t + at))), 0) / all;
};

/** Laid in so that what runs past the end carries on from the start. */
function tap(out: Pair, at: number, len: number, side: number, f: (i: number) => number) {
  const n = out[0].length, l = Math.sqrt(0.5 - side * 0.5), r = Math.sqrt(0.5 + side * 0.5);
  for (let i = 0; i < len; i++) { const v = f(i), k = (at + i) % n; out[0][k] += v * l; out[1][k] += v * r; }
}
/** A short tone that dies away, sliding as it goes. */
function blip(out: Pair, rate: number, at: number, side: number, peak: number, from: number, to: number, secs: number) {
  const len = Math.floor(rate * secs * 5), k = Math.exp(-1 / (rate * secs)); let p = 0, e = peak;
  const rise = Math.max(1, Math.floor(rate * 0.0008));
  tap(out, at, len, side, (i) => { p += (TAU * (from + (to - from) * Math.min(1, i / (rate * secs * 2)))) / rate; e *= k; return Math.sin(p) * e * Math.min(1, i / rise); });
}
/** A short burst of noise that dies away. */
function crack(out: Pair, rate: number, r: Rand, at: number, side: number, peak: number, secs: number, soft = 0) {
  const len = Math.floor(rate * secs * 5), k = Math.exp(-1 / (rate * secs)); let e = peak, y = 0;
  tap(out, at, len, side, () => { e *= k; y += ((r() * 2 - 1) - y) * (1 - soft); return y * e; });
}

const MAKE: Record<LoopId, (n: number, rate: number, r: Rand) => Pair> = {
  white: (n, _, r) => [white(n, r), white(n, r)],
  pink: (n, rate, r) => [looped(n, rate, (m) => pink(m, r)), looped(n, rate, (m) => pink(m, r))],
  brown: (n, rate, r) => [looped(n, rate, (m) => brown(m, r, rate)), looped(n, rate, (m) => brown(m, r, rate))],
  dark: (n, rate, r) => { const one = () => looped(n, rate, (m) => filter(brown(m, r, rate), rate, "low", 150, 0.6)); return [one(), one()]; },

  rain: (n, rate, r) => {
    const bed = () => looped(n, rate, (m) => filter(filter(pink(m, r), rate, "high", 700), rate, "low", 8500));
    const out: Pair = [bed(), bed()];
    for (let i = (n / rate) * 110; i > 0; i--) { const hz = 1800 + r() * 5200; blip(out, rate, Math.floor(r() * n), r() * 1.8 - 0.9, 0.16 * r() ** 4, hz, hz * 0.8, 0.0014 + r() * 0.003); }
    // The big ones, off a gutter.
    for (let i = (n / rate) * 5; i > 0; i--) { const hz = 500 + r() * 700; blip(out, rate, Math.floor(r() * n), r() * 1.6 - 0.8, 0.02 + 0.07 * r() ** 2, hz, hz * 1.7, 0.012 + r() * 0.012); }
    return out;
  },

  thunder: (n, rate, r) => {
    const out: Pair = [new Float32Array(n), new Float32Array(n)];
    for (const at of [0.06, 0.37, 0.71]) {
      const len = Math.floor(rate * (8 + r() * 4)), src = filter(brown(len, r, rate), rate, "low", 110 + r() * 160), src2 = filter(brown(len, r, rate), rate, "low", 110 + r() * 120), side = r() - 0.5;
      // Rolls: several claps from further and further along the same bolt.
      const rolls = Array.from({ length: 5 }, (_, i) => ({ at: rate * (i * 0.9 + r() * 0.8), long: rate * (0.7 + r() * 1.4 + i * 0.3), big: (1 - i * 0.15) * (0.5 + r() * 0.5) }));
      const env = (i: number) => rolls.reduce((s, q) => { const t = i - q.at; return t < 0 ? s : s + q.big * Math.min(1, t / (rate * 0.12)) * Math.exp(-t / q.long); }, 0) * Math.min(1, (len - i) / rate);
      const start = Math.floor(at * n);
      tap(out, start, len, side * 0.8, (i) => src[i] * env(i)); tap(out, start, len, -side * 0.8, (i) => src2[i] * env(i) * 0.6);
    }
    return out;
  },

  sea: (n, rate, r) => {
    // Waves at uneven gaps. Each draws up, breaks and runs back.
    const waves = [0.02, 0.29, 0.52, 0.79].map((at) => ({ at: at * n, up: rate * (2.4 + r() * 1.2), down: rate * (3 + r() * 1.6), big: 0.65 + r() * 0.35 }));
    const env = (i: number) => waves.reduce((s, w) => { let t = i - w.at; if (t < -n / 2) t += n; else if (t > n / 2) t -= n; return s + w.big * (t < 0 ? Math.exp((t * 3) / w.up) : Math.exp((-t * 1.7) / w.down)); }, 0);
    const one = (late: number) => {
      const a = looped(n, rate, (m) => pink(m, r)), out = new Float32Array(n); let y = 0, z = 0;
      for (let k = -rate; k < n; k++) { const i = (k + n) % n, e = env((i + n - late) % n), g = 1 - Math.exp((-TAU * (160 + 5200 * Math.min(1, e) ** 2.2)) / rate); y += (a[i] - y) * g; z += (y - z) * Math.min(1, g * 2); if (k >= 0) out[i] = z * (0.1 + e); }
      return out;
    };
    return [one(0), one(Math.floor(rate * 0.35))];
  },

  wind: (n, rate, r) => {
    const gust = wander(n, [[2, 1, r()], [5, 0.8, r()], [9, 0.45, r()], [17, 0.2, r()]]);
    const one = (late: number) => {
      const a = looped(n, rate, (m) => pink(m, r)), out = new Float32Array(n); let lo = 0, bp = 0;
      // A state variable filter: its note moves with the gust without a click.
      for (let k = -rate; k < n; k++) { const i = (k + n) % n, g = gust((i + late) % n), f = 2 * Math.sin((Math.PI * (170 + 720 * g * g)) / rate); lo += f * bp; bp += f * (a[i] - lo - 0.34 * bp); if (k >= 0) out[i] = (bp * 0.8 + lo * 0.35) * (0.12 + g * g * 1.3); }
      return out;
    };
    return [one(0), one(Math.floor(rate * 0.5))];
  },

  stream: (n, rate, r) => {
    const bed = () => looped(n, rate, (m) => filter(filter(pink(m, r), rate, "high", 450), rate, "low", 3600));
    const out: Pair = [bed(), bed()];
    // Bubbles. A small one rings high and short, and every one rises as it goes.
    for (let i = (n / rate) * 85; i > 0; i--) { const size = r(), hz = 380 + 2300 * size * size; blip(out, rate, Math.floor(r() * n), r() * 1.7 - 0.85, 0.11 * r() ** 2.4, hz, hz * (1.15 + r() * 0.5), 0.006 + 0.02 * (1 - size)); }
    return out;
  },

  fire: (n, rate, r) => {
    const flick = wander(n, [[7, 1, r()], [23, 0.7, r()], [61, 0.5, r()], [131, 0.3, r()]]);
    const bed = () => { const a = looped(n, rate, (m) => filter(brown(m, r, rate), rate, "low", 420)); for (let i = 0; i < n; i++) a[i] *= 0.35 + flick(i); return a; };
    const out: Pair = [bed(), bed()];
    for (let i = (n / rate) * 13; i > 0; i--) {
      const at = Math.floor(r() * n), side = r() * 1.2 - 0.6, big = r() ** 5;
      // One split sets off a few small ones.
      for (let k = 0, m = 1 + Math.floor(r() * 4); k < m; k++) crack(out, rate, r, at + Math.floor(r() * rate * 0.06), side, (0.05 + 0.75 * big) / (k + 1), 0.0006 + r() * 0.004, r() * 0.6);
    }
    return out;
  },

  night: (n, rate, r) => {
    const bed = () => looped(n, rate, (m) => filter(filter(pink(m, r), rate, "high", 200), rate, "low", 1200));
    const out: Pair = [bed(), bed()]; for (const c of out) for (let i = 0; i < n; i++) c[i] *= 0.045;
    for (const [hz, gap, side, peak, pulses] of [[4180, 0.75, -0.7, 0.05, 3], [4630, 0.6, 0.6, 0.035, 4], [3720, 1.2, 0.1, 0.028, 5], [5100, 0.9, -0.2, 0.012, 3]] as const) {
      const times = Math.round(n / rate / gap); let quiet = 0;
      for (let c = 0; c < times; c++) {
        if (quiet > 0) { quiet--; continue; } if (r() < 0.09) quiet = 2 + Math.floor(r() * 3);
        const at = Math.floor(((c + r() * 0.12) / times) * n), len = Math.floor(rate * 0.034);
        for (let p = 0; p < pulses; p++) tap(out, at + p * Math.floor(rate * 0.05), len, side, (i) => Math.sin((TAU * hz * i) / rate) * Math.sin((Math.PI * i) / len) * peak * (0.7 + 0.3 * (p / pulses)));
      }
    }
    return out;
  },

  fan: (n, rate, r) => {
    const air = () => looped(n, rate, (m) => filter(brown(m, r, rate), rate, "low", 520)), out: Pair = [air(), air()];
    // Whole turns only, so the hum joins up.
    for (const [hz, m] of [[49, 0.03], [98, 0.045], [147, 0.016], [196, 0.01], [392, 0.003]]) { const w = (TAU * Math.round((hz * n) / rate)) / n; for (let i = 0; i < n; i++) { const v = Math.sin(w * i) * m * (1 + 0.16 * Math.sin((TAU * 13 * i) / n)); out[0][i] += v; out[1][i] += v; } }
    return out;
  },

  train: (n, rate, r) => {
    const bed = () => { const a = looped(n, rate, (m) => filter(brown(m, r, rate), rate, "low", 330)); for (let i = 0; i < n; i++) a[i] *= 0.8 + 0.2 * Math.sin((TAU * 20 * i) / n); return a; };
    const out: Pair = [bed(), bed()];
    // Two axles over a joint, then the two behind them.
    for (let b = 0; b < 10; b++) for (const [t, m] of [[0, 1], [0.17, 0.8], [0.78, 0.7], [0.95, 0.55]]) {
      const at = Math.floor((b / 10) * n + t * rate + r() * rate * 0.012), side = (t < 0.5 ? -1 : 1) * 0.35, peak = m * (0.85 + r() * 0.3);
      blip(out, rate, at, side, 0.2 * peak, 120, 74, 0.045); crack(out, rate, r, at, side, 0.13 * peak, 0.012, 0.75);
    }
    return out;
  },

  vinyl: (n, rate, r) => {
    const bed = () => looped(n, rate, (m) => { const a = filter(pink(m, r), rate, "high", 1500), b = filter(brown(m, r, rate), rate, "low", 70); for (let i = 0; i < m; i++) a[i] = a[i] * 0.12 + b[i] * 0.3; return a; });
    const out: Pair = [bed(), bed()];
    for (let i = (n / rate) * 16; i > 0; i--) crack(out, rate, r, Math.floor(r() * n), r() * 1.4 - 0.7, 0.015 + 0.32 * r() ** 7, 0.0003 + r() * 0.0009, 0.2);
    return out;
  },

  pad: (n, rate, r) => {
    const out: Pair = [new Float32Array(n), new Float32Array(n)], chords = [[110, 164.81, 246.94, 329.63, 493.88], [87.31, 174.61, 220, 329.63, 392], [130.81, 196, 246.94, 293.66, 392], [98, 146.83, 246.94, 293.66, 440]];
    const every = n / chords.length, long = Math.floor(every * 1.7);
    chords.forEach((notes, c) => notes.forEach((hz, k) => {
      for (const [times, much, off] of [[1, 1, -0.28], [1, 0.8, 0.31], [2, 0.16, 0.1], [3, 0.05, -0.1]]) {
        const w = (TAU * (hz * times + off)) / rate, cs = Math.cos(w), sn = Math.sin(w), at = Math.floor(c * every + (k * every) / 14), side = (k / (notes.length - 1)) * 1.2 - 0.6 + off * 0.5, a = r() * TAU;
        let x = Math.cos(a), y = Math.sin(a);
        tap(out, at, long, side, (i) => { const nx = x * cs - y * sn; y = x * sn + y * cs; x = nx; const e = Math.sin((Math.PI * i) / long); return y * e * e * (much * 0.05) / (1 + k * 0.35); });
      }
    }));
    return out;
  },
};

/** What the ear makes of it: low notes count for little. Roughly the A curve. */
export function loudness(a: Float32Array, rate: number): number {
  const p = Math.exp((-TAU * 260) / rate), q = Math.exp((-TAU * 110) / rate); let lx = 0, ly = 0, mx = 0, my = 0, s = 0;
  for (let i = 0; i < a.length; i++) { const y = p * (ly + a[i] - lx); lx = a[i]; ly = y; const z = q * (my + y - mx); mx = y; my = z; s += z * z; }
  return Math.sqrt(s / a.length);
}
const EVEN = 0.05, TOP = 0.94;

/** One loop, as loud to the ear as every other unless its peaks won't allow it. */
export function render(id: LoopId, seed = 7): Loop {
  const [secs, rate] = SIZE[id], n = Math.floor(secs * rate), data = MAKE[id](n, rate, rand(seed + LOOPS.indexOf(id) * 101));
  // Nothing under twenty hertz: it can't be heard and it moves the speaker.
  for (const a of data) { let m = 0; for (const v of a) m += v; m /= n; for (let i = 0; i < n; i++) a[i] -= m; }
  let peak = 0; for (const a of data) for (const v of a) if (Math.abs(v) > peak) peak = Math.abs(v);
  const loud = Math.max(loudness(data[0], rate), loudness(data[1], rate)), g = Math.min(EVEN / (loud || 1), TOP / (peak || 1));
  for (const a of data) for (let i = 0; i < n; i++) a[i] *= g;
  return { rate, data };
}

/** How much of each colour makes a shade: nought is light, one is dark. Neighbours only, and as loud all the way along. */
export function shadeOf(shade: number): [number, number, number, number] {
  const p = Math.min(1, Math.max(0, shade)) * 3, i = Math.min(2, Math.floor(p)), k = (p - i) * (Math.PI / 2), out: [number, number, number, number] = [0, 0, 0, 0];
  out[i] = Math.cos(k); out[i + 1] = Math.sin(k);
  return out;
}
