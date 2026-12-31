/**
 * The mark, poured in metal.
 *
 * No renderer and no canvas: every point works out for itself how the surface
 * tilts there and what of the room it reflects, so the same file gives the
 * same picture on any machine. The outline is the one in
 * features/glyphs/mark-shape.ts, blown up like a balloon.
 */
import sharp from "sharp";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** What a soap film does when it is pushed from behind and held at the outline. */
function inflate(inside, n, rounds) {
  const h = new Float32Array(n * n), w = 2 / (1 + Math.PI / (n * 0.34));
  for (let r = 0; r < rounds; r++) for (let odd = 0; odd < 2; odd++) for (let y = 1; y < n - 1; y++) for (let x = 1 + ((y + odd) & 1), i = y * n + x; x < n - 1; x += 2, i += 2) if (inside[i]) h[i] += w * ((h[i - 1] + h[i + 1] + h[i - n] + h[i + n] + 1) / 4 - h[i]);
  let top = 0; for (const v of h) if (v > top) top = v;
  for (let i = 0; i < h.length; i++) h[i] = Math.sqrt(Math.max(0, h[i]) / top);
  for (let k = 0; k < 4; k++) { const was = h.slice(); for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) if (inside[i]) h[i] = (was[i] * 4 + 2 * (was[i - 1] + was[i + 1] + was[i - n] + was[i + n]) + was[i - n - 1] + was[i - n + 1] + was[i + n - 1] + was[i + n + 1]) / 16; }
  return h;
}

/** The room it stands in: a black floor, one long window, a lamp overhead. All of it grey. */
function room([x, ry, z]) {
  const y = ry + 0.1 * Math.sin(x * 2.6 + 0.9) + 0.05 * Math.sin(x * 6.1 + z * 2);
  let c = mix(0.24, 0.03, step(-1, -0.42, y));
  c = mix(c, 0.97, step(-0.03, 0.1, y) * (1 - step(0.12, 0.6, y)));
  c = mix(c, 0.16, step(0.36, 0.7, y));
  c += step(0.78, 0.92, y) * 0.9;
  return c;
}

/** RGBA, `size` across, transparent round the mark. `inset` is the air round it, in hundredths. */
export async function metal(path, size, inset = 0) {
  const n = 768, k = (100 - inset * 2) / 100, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 100 100"><g transform="translate(${inset} ${inset}) scale(${k})"><path d="${path}" fill="#fff" fill-rule="evenodd"/></g></svg>`;
  const ink = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).raw().toBuffer();
  const h = inflate(Uint8Array.from(ink, (v) => (v > 40 ? 1 : 0)), n, 900), out = Buffer.alloc(n * n * 4), s = n / 256;
  const at = (x, y) => { const a = clamp(x, 0, n - 1.001), b = clamp(y, 0, n - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * n + i; return mix(mix(h[q], h[q + 1], u), mix(h[q + n], h[q + n + 1], u), v); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x; if (!ink[i]) continue;
    const e = 1.4 * s, f = 3 * s;
    const gx = at(x + e, y) - at(x - e, y) + 0.5 * (at(x + f, y) - at(x - f, y)), gy = at(x, y + e) - at(x, y - e) + 0.5 * (at(x, y + f) - at(x, y - f));
    const N = unit([-gx * 2.6 + 0.02, gy * 2.6 + 0.1, 0.52]), q = [(x / n) * 2 - 1, 1 - (y / n) * 2], V = unit([q[0] * -0.18, q[1] * -0.18, -1]), d = 2 * (N[0] * V[0] + N[1] * V[1] + N[2] * V[2]);
    let c = room(unit([V[0] - d * N[0], V[1] - d * N[1], V[2] - d * N[2]]));
    c = mix(c, 0.92, (1 - Math.max(N[2], 0)) ** 3 * 0.3) + 0.05; c /= 1 + c * 0.1;
    const v = Math.round(clamp(c) * 255);
    out[i * 4] = v; out[i * 4 + 1] = v; out[i * 4 + 2] = v; out[i * 4 + 3] = ink[i];
  }
  return sharp(out, { raw: { width: n, height: n, channels: 4 } }).resize(size, size, { kernel: "lanczos3" }).png().toBuffer();
}
