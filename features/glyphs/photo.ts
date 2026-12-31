import { blur, clamp } from "./shapes";

const KEY = "sage-hero-photo", MOST = 560;

/**
 * How much each point belongs to what the picture is of, from nought to one.
 *
 * The edges are taken to be background and the middle to be the subject. Each
 * is boiled down to a few colours, and a point goes with whichever it is
 * nearer to. Twice, because the first guess says where to look for the second.
 */
export function subject(px: Uint8ClampedArray, w: number, h: number): Float32Array | null {
  const n = w * h, mask = new Float32Array(n);
  const near = (i: number, set: number[][]) => { let d = 1e9; for (const c of set) d = Math.min(d, (px[i * 4] - c[0]) ** 2 + (px[i * 4 + 1] - c[1]) ** 2 + (px[i * 4 + 2] - c[2]) ** 2); return Math.sqrt(d); };
  const few = (at: number[], k: number) => {
    let set = Array.from({ length: k }, (_, j) => { const i = at[Math.floor(((j + 0.5) / k) * at.length)] * 4; return [px[i], px[i + 1], px[i + 2]]; });
    for (let r = 0; r < 7; r++) {
      const sum = set.map(() => [0, 0, 0, 0]);
      for (const i of at) { let b = 0, d = 1e9; set.forEach((c, j) => { const e = (px[i * 4] - c[0]) ** 2 + (px[i * 4 + 1] - c[1]) ** 2 + (px[i * 4 + 2] - c[2]) ** 2; if (e < d) { d = e; b = j; } }); const s = sum[b]; s[0] += px[i * 4]; s[1] += px[i * 4 + 1]; s[2] += px[i * 4 + 2]; s[3]++; }
      set = set.map((c, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : c));
    }
    return set;
  };
  let back: number[] = [], front: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, i = y * w + x;
    // The foot of a picture is as often the subject's shoulders as it is the ground.
    if (u < 0.06 || u > 0.94 || v < 0.06) back.push(i); else if (((u - 0.5) / 0.26) ** 2 + ((v - 0.54) / 0.34) ** 2 < 1) front.push(i);
  }
  for (let pass = 0; pass < 2; pass++) {
    const B = few(back, 5), F = few(front, 5);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, b = near(i, B), f = near(i, F), mid = 1 - Math.min(1, Math.hypot((x / w - 0.5) / 0.62, (y / h - 0.54) / 0.68));
      mask[i] = clamp((b / (b + f + 1e-3) - 0.34 + mid * 0.3) / 0.3);
    }
    blur(mask, w, h, 2);
    if (!pass) { const b2: number[] = [], f2: number[] = []; for (let i = 0; i < n; i++) if (mask[i] < 0.2) b2.push(i); else if (mask[i] > 0.8) f2.push(i); if (b2.length < n * 0.05 || f2.length < n * 0.04) return null; back = b2; front = f2; }
  }
  // Only what joins on to the middle is the subject. A bright cloud of the same colour is not.
  const joined = new Uint8Array(n), todo: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask[i] > 0.55 && ((x / w - 0.5) / 0.16) ** 2 + ((y / h - 0.52) / 0.24) ** 2 < 1) { joined[i] = 1; todo.push(i); } }
  while (todo.length) { const i = todo.pop()!, x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !joined[j] && mask[j] > 0.55) { joined[j] = 1; todo.push(j); } }
  const round = blur(Float32Array.from(joined), w, h, 3);
  let on = 0; for (let i = 0; i < n; i++) { mask[i] *= clamp(round[i] * 2.4); on += mask[i]; }
  return on / n > 0.05 && on / n < 0.8 ? mask : null;
}
/** With no telling which part is the subject, the middle stands and the rest falls away into the dark. */
const middle = (w: number, h: number) => Float32Array.from({ length: w * h }, (_, i) => clamp((1.02 - Math.hypot(((i % w) / w - 0.5) / 0.5, (((i / w) | 0) / h - 0.5) / 0.5)) / 0.42));
/** The part of it that has anything in it, with a little room round it. */
function bounds(mask: Float32Array, w: number, h: number): [number, number, number, number] {
  const cols = new Float32Array(w), rows = new Float32Array(h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = mask[y * w + x]; cols[x] += v / h; rows[y] += v / w; }
  const ends = (a: Float32Array) => { let p = 0, q = a.length - 1; while (p < q && a[p] < 0.025) p++; while (q > p && a[q] < 0.025) q--; const pad = a.length * 0.03; return [Math.max(0, Math.floor(p - pad)), Math.min(a.length, Math.ceil(q + pad))]; };
  const [l, r] = ends(cols), [t, b] = ends(rows); return [l, t, Math.max(24, r - l), Math.max(24, b - t)];
}

/**
 * A photo made small, grey and full of contrast, which is all that characters
 * can show. `on` says what it stands on: "photo" cuts the subject out of
 * whatever is behind it, "black" is one that was drawn on black already.
 */
export async function photoFrom(f: Blob, { on }: { on?: "photo" | "black" } = {}): Promise<string> {
  const im = await createImageBitmap(f), k = Math.min(1, MOST / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, c.width, c.height); im.close();
  const { width: w, height: h } = c, d = x.getImageData(0, 0, w, h), n = w * h, grey = new Uint8Array(n);
  let see = 0, clear = 0; for (let i = 0; i < n; i++) { grey[i] = d.data[i * 4] * 0.3 + d.data[i * 4 + 1] * 0.59 + d.data[i * 4 + 2] * 0.11; if (d.data[i * 4 + 3] < 40) clear++; }
  // It is asked for on black and mostly comes that way. When its edges are light it is cut out like any other.
  let rim = 0, rims = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < w * 0.05 || x > w * 0.95 || y < h * 0.05) { rim += grey[y * w + x]; rims++; }
  const cut = clear > n * 0.1, mask = !on ? null : on === "black" && rim / rims < 26 ? blur(Float32Array.from(grey, (v) => clamp((v - 9) / 22)), w, h, 3) : cut ? Float32Array.from(grey, (_, i) => d.data[i * 4 + 3] / 255) : subject(d.data, w, h) ?? middle(w, h);
  const many = new Uint32Array(256);
  for (let i = 0; i < n; i++) if (!mask || mask[i] > 0.5) { many[grey[i]]++; see++; }
  let sum = 0, lo = 0, hi = 255;
  for (let i = 0; i < 256; i++) { sum += many[i]; if (sum < see * 0.03) lo = i; if (sum < see * 0.97) hi = i; }
  // The dim side of a face is as much of it as the bright side. Each part is set against its own surroundings, and half of that is kept.
  const wide = Math.max(8, Math.round(w / 9)), mean = mask && blur(Float32Array.from(grey), w, h, wide), spread = mask && blur(Float32Array.from(grey, (v) => v * v), w, h, wide);
  for (let i = 0; i < n; i++) {
    let v = clamp((grey[i] - lo) / Math.max(1, hi - lo));
    if (mask && mean && spread) { const own = clamp(0.5 + (grey[i] - mean[i]) / (2.6 * Math.sqrt(Math.max(90, spread[i] - mean[i] * mean[i])))); v = mask[i] * clamp(0.07 + 0.95 * (0.42 * v + 0.58 * own)); }
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v * 255; d.data[i * 4 + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  if (mask) { const [l, t, cw, ch] = bounds(mask, w, h), part = x.getImageData(l, t, Math.min(cw, w - l), Math.min(ch, h - t)); c.width = part.width; c.height = part.height; x.putImageData(part, 0, 0); }
  return c.toDataURL("image/jpeg", 0.8);
}
export const keptPhoto = { read: () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } }, write: (s: string) => { try { if (s) localStorage.setItem(KEY, s); else localStorage.removeItem(KEY); return true; } catch { return false; } } };
