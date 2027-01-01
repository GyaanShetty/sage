import type { Drawn } from "./shaders";
import type { Sign } from "./signs";

export type Shape = "head" | Exclude<Drawn, "word"> | "time";
/** What to draw. `text` is the word, the time or the name of a sign; `photo` is the address of a picture. */
export interface Picture { id: Shape | "word" | "sign"; text?: string; photo?: string }
export const sign = (s: Sign): Picture => ({ id: "sign", text: s });
/** The same one, if perhaps a minute later. */
export const sameAs = (a?: Picture | null, b?: Picture | null) => !!a && !!b && a.id === b.id && (a.id === "time" || (a.text === b.text && a.photo === b.photo));
/** Where the picture goes, as parts of the canvas from its top left. */
export interface Area { x: number; y: number; w: number; h: number }
export const keyOf = (p: Picture) => `${p.id}${p.text ?? ""}${p.photo ? p.photo.length + p.photo.slice(p.photo.length >> 1).slice(0, 24) : ""}`;

/** The ones that can be asked for by name. */
export const NAMED: { id: Shape; name: string }[] = [
  { id: "head", name: "Head" }, { id: "horse", name: "Horse" }, { id: "mark", name: "Mark" }, { id: "dumbbell", name: "Dumbbell" },
  { id: "market", name: "Candles" }, { id: "cup", name: "Cup" }, { id: "eye", name: "Eye" }, { id: "rain", name: "Rain" }, { id: "hourglass", name: "Hourglass" }, { id: "time", name: "Time" },
];

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/**
 * Where a square falls along a line that visits every square and never jumps.
 * Two pictures read along it are matched near with near, so neighbours fly together.
 */
export function along(x: number, y: number): number {
  let d = 0;
  for (let s = 256; s > 0; s >>= 1) {
    const a = (x & s) > 0 ? 1 : 0, b = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * a) ^ b);
    if (!b) { if (a) { x = 511 - x; y = 511 - y; } [x, y] = [y, x]; }
  }
  return d;
}

/** How far every point is from an outline, in points: inside is above nought. */
export function distances(ink: Uint8ClampedArray, w: number, h: number): Float32Array {
  const far = 1e4;
  const run = (inside: boolean) => {
    const X = new Float32Array(w * h).fill(far), Y = new Float32Array(w * h).fill(far);
    for (let i = 0; i < w * h; i++) if ((ink[i * 4 + 3] > 127) !== inside) X[i] = Y[i] = 0;
    const t = (i: number, j: number, a: number, b: number) => { const x = X[j] + a, y = Y[j] + b; if (x * x + y * y < X[i] * X[i] + Y[i] * Y[i]) { X[i] = x; Y[i] = y; } };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) { const i = y * w + x; if (y) { t(i, i - w, 0, 1); if (x) t(i, i - w - 1, 1, 1); if (x < w - 1) t(i, i - w + 1, 1, 1); } if (x) t(i, i - 1, 1, 0); }
      for (let x = w - 2; x >= 0; x--) t(y * w + x, y * w + x + 1, 1, 0);
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (y < h - 1) { t(i, i + w, 0, 1); if (x) t(i, i + w - 1, 1, 1); if (x < w - 1) t(i, i + w + 1, 1, 1); } if (x < w - 1) t(i, i + 1, 1, 0); }
      for (let x = 1; x < w; x++) t(y * w + x, y * w + x - 1, 1, 0);
    }
    return X.map((x, i) => Math.hypot(x, Y[i]));
  };
  const p = run(true), q = run(false);
  return blur(p.map((v, i) => clamp(v - q[i], -90, 90)), w, h, 2);
}

/** A running sum, so a wide blur costs what a narrow one does. */
export function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const b = new Float32Array(a.length), n = 2 * r + 1;
  const pass = (from: Float32Array, to: Float32Array, len: number, by: number, lines: number, next: number) => {
    for (let l = 0; l < lines; l++) {
      const o = l * next, last = o + (len - 1) * by; let s = from[o] * (r + 1);
      for (let k = 1; k <= r; k++) s += from[Math.min(o + k * by, last)];
      for (let i = 0; i < len; i++) { const at = o + i * by; to[at] = s / n; s += from[Math.min(at + (r + 1) * by, last)] - from[Math.max(at - r * by, o)]; }
    }
  };
  for (let k = 0; k < 2; k++) { pass(a, b, w, 1, h, w); pass(b, a, h, w, w, 1); }
  return a;
}

/**
 * How deep each point of the marble head is.
 *
 * The photograph only has light in it, so the big shape is told: an egg, a
 * neck, a nose, two sockets, a mouth. What the photograph adds on top is the
 * curls and the lids.
 */
export function relief(light: Float32Array, w: number, h: number): Float32Array {
  const soft = blur(light.slice(), w, h, 1), wide = blur(light.slice(), w, h, 9), z = new Float32Array(w * h), g = (a: number, s: number) => Math.exp((-a * a) / (s * s));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = i * 2, Y = j * 2, k = j * w + i, egg = 1 - ((X - 318) / 203) ** 2 - ((Y - 405) / 350) ** 2, neck = 1 - ((X - 322) / 126) ** 2;
    let v = Math.sqrt(Math.max(0, egg)) * 1.02;
    if (Y > 560) v = Math.max(v, Math.sqrt(Math.max(0, neck)) * 0.5 * clamp((Y - 560) / 60));
    const nose = clamp((Y - 370) / 140) * clamp((536 - Y) / 22);
    v += 0.3 * g(X - 306, 19 + nose * 13) * nose * (0.35 + 0.65 * nose);
    v -= 0.1 * g(X - 232, 46) * g(Y - 420, 30) + 0.1 * g(X - 390, 46) * g(Y - 420, 30);
    v += 0.045 * g(X - 232, 28) * g(Y - 420, 20) + 0.045 * g(X - 390, 28) * g(Y - 420, 20) + 0.05 * g(Y - 368, 20) * g(X - 310, 120);
    v += 0.07 * g(X - 312, 48) * g(Y - 568, 15) + 0.07 * g(X - 312, 40) * g(Y - 586, 13) - 0.03 * g(X - 312, 56) * g(Y - 577, 5) + 0.08 * g(X - 312, 60) * g(Y - 640, 38);
    z[k] = v + (soft[k] - wide[k]) * (Y < 360 ? 0.34 : 0.24) * clamp(wide[k] * 2);
  }
  return blur(z, w, h, 2);
}
