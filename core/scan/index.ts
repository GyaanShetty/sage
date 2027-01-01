/** A photograph of a page, made flat. Everything here works on plain pixels, so it runs in a worker and in a test. */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
/** A corner, in shares of the picture's width and height. */
export type Point = [x: number, y: number];
export type Quad = [tl: Point, tr: Point, br: Point, bl: Point];
export type Look = "colour" | "clean" | "ink";
export const WHOLE: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Four points in any order, put in theirs: top left first, then round. */
export function inOrder(p: Point[]): Quad {
  const cx = p.reduce((a, b) => a + b[0], 0) / 4, cy = p.reduce((a, b) => a + b[1], 0) / 4;
  const r = [...p].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const first = r.reduce((m, q, i) => (q[0] + q[1] < r[m][0] + r[m][1] ? i : m), 0);
  return [0, 1, 2, 3].map((i) => r[(first + i) % 4]) as Quad;
}
/** Worth believing: it bulges nowhere inward and covers a fair part of the picture. */
export function sound(q: Quad, least = 0.12): boolean {
  let area = 0, turn = 0;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; area += a[0] * b[1] - b[0] * a[1]; turn += (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0 ? 1 : 0; }
  return turn === 4 && Math.abs(area) / 2 >= least;
}

/** How big the flat page is, from its sides in the picture, and no bigger than `most`. */
export function sizeOf(q: Quad, w: number, h: number, most = 2200): { width: number; height: number } {
  const d = (a: Point, b: Point) => Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h), x = Math.max(d(q[0], q[1]), d(q[3], q[2])), y = Math.max(d(q[0], q[3]), d(q[1], q[2])), by = Math.min(1, most / Math.max(x, y, 1));
  return { width: Math.max(8, Math.round(x * by)), height: Math.max(8, Math.round(y * by)) };
}
/** From the unit square to the four corners. */
function across([a, b, c, d]: Quad) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1], det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const m = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]];
  return (u: number, v: number): Point => { const w = g * u + h * v + 1; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };
}
export function flatten(src: Pixels, q: Quad, most?: number): Pixels {
  const { width: W, height: H } = sizeOf(q, src.width, src.height, most), to = across(q), out = new Uint8ClampedArray(W * H * 4), s = src.data, sw = src.width, sh = src.height;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const [u, v] = to((x + 0.5) / W, (y + 0.5) / H), fx = Math.max(0, Math.min(sw - 1.001, u * sw - 0.5)), fy = Math.max(0, Math.min(sh - 1.001, v * sh - 0.5)), x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, i = (y0 * sw + x0) * 4, r = i + (x0 + 1 < sw ? 4 : 0), dn = y0 + 1 < sh ? sw * 4 : 0;
    for (let c = 0; c < 3; c++) out[o + c] = (s[i + c] * (1 - ax) + s[r + c] * ax) * (1 - ay) + (s[i + dn + c] * (1 - ax) + s[r + dn + c] * ax) * ay;
    out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}
export function turned(p: Pixels, quarters: number): Pixels {
  const n = ((quarters % 4) + 4) % 4; if (!n) return p;
  const W = n % 2 ? p.height : p.width, H = n % 2 ? p.width : p.height, from = new Uint32Array(p.data.buffer, p.data.byteOffset, p.width * p.height), out = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [sx, sy] = n === 1 ? [y, p.height - 1 - x] : n === 2 ? [p.width - 1 - x, p.height - 1 - y] : [p.width - 1 - y, x]; out[y * W + x] = from[sy * p.width + sx]; }
  return { data: new Uint8ClampedArray(out.buffer), width: W, height: H };
}

/** How bright the bare paper is all over the page, as a small map. A shadow is paper that is darker. */
function paper(p: Pixels, cell: number) {
  const W = Math.ceil(p.width / cell), H = Math.ceil(p.height / cell); let map = new Float32Array(W * H);
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
    const bins = new Uint32Array(32); let n = 0;
    for (let y = cy * cell; y < Math.min(p.height, (cy + 1) * cell); y += 2) for (let x = cx * cell; x < Math.min(p.width, (cx + 1) * cell); x += 2) { const i = (y * p.width + x) * 4; bins[(p.data[i] * 0.3 + p.data[i + 1] * 0.59 + p.data[i + 2] * 0.11) >> 3]++; n++; }
    let left = n * 0.15, b = 31; while (b > 0 && (left -= bins[b]) > 0) b--;
    map[cy * W + cx] = b * 8 + 4;
  }
  // A cell that is all ink, or a dark picture, borrows from the paper round it.
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float32Array(map.length);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0, n = 0, max = 0; for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) { const v = map[j * W + i]; sum += v; n++; if (v > max) max = v; } next[y * W + x] = pass < 2 ? Math.max(map[y * W + x], max * 0.94) : sum / n; }
    map = next;
  }
  return (x: number, y: number) => { const fx = Math.max(0, Math.min(W - 1, x / cell - 0.5)), fy = Math.max(0, Math.min(H - 1, y / cell - 0.5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), ax = fx - x0, ay = fy - y0; return (map[y0 * W + x0] * (1 - ax) + map[y0 * W + x1] * ax) * (1 - ay) + (map[y1 * W + x0] * (1 - ax) + map[y1 * W + x1] * ax) * ay; };
}
/** `clean` takes the shadows off and turns the paper white. `ink` leaves only black and white. */
export function dressed(p: Pixels, look: Look): Pixels {
  if (look === "colour") return p;
  const light = paper(p, Math.max(12, Math.round(Math.max(p.width, p.height) / 60))), out = new Uint8ClampedArray(p.data.length);
  for (let y = 0, i = 0; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) {
    const by = 255 / Math.max(40, light(x, y));
    if (look === "ink") { const g = (p.data[i] * 0.3 + p.data[i + 1] * 0.59 + p.data[i + 2] * 0.11) * by; out[i] = out[i + 1] = out[i + 2] = Math.max(0, Math.min(255, (g - 130) * 4)); }
    else for (let c = 0; c < 3; c++) out[i + c] = (p.data[i + c] * by - 18) * 1.16;
    out[i + 3] = 255;
  }
  return { data: out, width: p.width, height: p.height };
}

export interface Word { text: string; /** In shares of the page. */ x: number; y: number; w: number; h: number }
/** Lines as they were broken on paper, joined back into paragraphs. */
export function tidy(raw: string): string {
  return raw.replace(/\r/g, "").split(/\n\s*\n+/).map((para) => {
    const lines = para.split("\n").map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)); if (!lines.length) return "";
    const long = Math.max(...lines.map((l) => l.length));
    return lines.reduce((a, l, i) => { if (!i) return l; const was = lines[i - 1], list = /^([-*•▪]|\d{1,2}[.)]|[a-z][.)])\s/i.test(l); return !list && was.length > long * 0.72 && long > 34 ? (/\p{L}-$/u.test(a) && /^\p{Ll}/u.test(l) ? a.slice(0, -1) + l : `${a} ${l}`) : `${a}\n${l}`; }, "");
  }).filter(Boolean).join("\n\n");
}

/** Lines as they stand on the page, put back into paragraphs by the gaps between them. */
export function paragraphs(lines: { text: string; y: number; h: number }[]): string {
  // The edge of the paper and a fold are often read as a bar.
  const l = lines.map((x) => ({ ...x, text: x.text.replace(/^[\s|¦_~]+(?=\S)|[\s|¦_~]+$/g, "").trim() })).filter((x) => /[\p{L}\p{N}]/u.test(x.text)), steps = l.slice(1).map((x, i) => x.y - l[i].y).filter((d) => d > 0).sort((a, b) => a - b), pitch = steps[Math.floor(steps.length * 0.4)] ?? 0;
  return tidy(l.reduce((t, x, i) => { const d = i ? x.y - l[i - 1].y : 0; return i ? `${t}${d < 0 || d > pitch * 1.3 ? "\n\n" : "\n"}${x.text}` : x.text; }, ""));
}

/** What a receipt says was paid, and who to. Null where it can't tell. */
export function receipt(text: string): { amount: number | null; who: string } {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean), num = (s: string) => [...s.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{2,3})+|\d{1,7})(\.\d{1,2})?(?![\d.,]*\d)/g)].map((m) => Number(m[1].replace(/,/g, "") + (m[2] ?? ""))).filter((n) => n > 0 && n < 1e7);
  const rank = (l: string) => (/\b(grand|net)\s*(total|amount|payable)|amount\s*(paid|payable|due)|total\s*(payable|due|amount)|balance\s*due/i.test(l) ? 3 : /\btotal\b/i.test(l) && !/sub\s*-?\s*total|total\s*(items|qty|quantity|savings|discount|tax|gst)/i.test(l) ? 2 : 0);
  let best: { r: number; n: number } | null = null;
  lines.forEach((l, i) => { const r = rank(l); if (!r) return; const n = num(l).at(-1) ?? (num(lines[i + 1] ?? "").length === 1 && !/[a-z]{3}/i.test(lines[i + 1]) ? num(lines[i + 1])[0] : undefined); if (n && (!best || r > best.r || (r === best.r && n > best.n))) best = { r, n }; });
  const who = lines.slice(0, 6).find((l) => (l.match(/\p{L}/gu)?.length ?? 0) >= 4 && !/invoice|receipt|bill|gst|tax|phone|tel|date|www|@|road|street/i.test(l)) ?? "";
  return { amount: (best as { n: number } | null)?.n ?? null, who: who.replace(/[^\p{L}\p{M}\p{N}&'. -]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60) };
}
