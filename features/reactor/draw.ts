/** Drawing for the reactor and everything ringed like it. Pure canvas. */

export const TAU = Math.PI * 2;
export type Ctx = CanvasRenderingContext2D;

export const ink = (rgb: string, a: number) => `rgb(${rgb} / ${a})`;

export function arc(ctx: Ctx, x: number, y: number, r: number, from: number, to: number, width: number, style: string) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), from, to);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
}

/** Ticks round a circle, with a bright window sweeping past them. */
export function ticks(ctx: Ctx, x: number, y: number, r: number, n: number, len: number, rgb: string, at: number, dim = 0.16, lit = 0.9) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    let d = Math.abs(((a - at) % TAU + TAU) % TAU);
    if (d > Math.PI) d = TAU - d;
    const glow = Math.max(0, 1 - d / 0.7);
    const l = i % (n / 12) === 0 ? len * 1.7 : len;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a) * (r + l), y + Math.sin(a) * (r + l));
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(rgb, dim + glow * glow * (lit - dim));
    ctx.stroke();
  }
}

/** Broken arcs that turn. */
export function dashes(ctx: Ctx, x: number, y: number, r: number, parts: [number, number][], turn: number, width: number, style: string) {
  for (const [from, to] of parts) arc(ctx, x, y, r, turn + from * TAU, turn + to * TAU, width, style);
}

export function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, ink(rgb, a));
  g.addColorStop(0.4, ink(rgb, a * 0.35));
  g.addColorStop(1, ink(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Slows into its stop. */
export const settle = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 4;

/**
 * Wedge-shaped coils round a ring, each brighter as the charge passes it.
 * `built` under 1 is the ring part-way through going together: the coils come
 * in from outside one after another and lock.
 */
export function coils(ctx: Ctx, x: number, y: number, inner: number, outer: number, n: number, rgb: string, charge: number, energy: number, turn = 0, built = 1) {
  const gap = 0.2;
  for (let i = 0; i < n; i++) {
    const p = built >= 1 ? 1 : settle((built * (n + 3) - i) / 4);
    if (p <= 0) continue;
    const out = (1 - p) * outer * 0.8;
    const from = turn + ((i + gap / 2) / n) * TAU, to = turn + ((i + 1 - gap / 2) / n) * TAU;
    const pull = (to - from) * 0.08;
    const wave = 0.5 + 0.5 * Math.cos(((i / n) * TAU) - charge);
    const a = (0.1 + wave * wave * 0.28 + energy * 0.42) * p;
    ctx.beginPath();
    ctx.arc(x, y, outer + out, from, to);
    ctx.arc(x, y, inner + out, to - pull, from + pull, true);
    ctx.closePath();
    ctx.fillStyle = ink(rgb, a);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(rgb, Math.min(1, a + 0.28 * p));
    ctx.stroke();
  }
}

/**
 * The reactor. `r` is its whole radius; `energy` runs from 0 at rest to 1.
 * Small ones leave out what would only be mush at that size.
 */
export function reactor(ctx: Ctx, x: number, y: number, r: number, t: number, energy: number, rgb: string, built = 1) {
  const small = r < 40;
  const beat = 0.5 + 0.5 * Math.sin(t * 2.1);
  glow(ctx, x, y, r, rgb, 0.1 + energy * 0.24 + beat * 0.05);
  if (!small) {
    const on = settle(built * 1.5);
    ticks(ctx, x, y, r * (0.93 + (1 - on) * 0.4), 72, r * 0.03, rgb, t * 0.9 % TAU, 0.14 * on, 0.95 * on);
    dashes(ctx, x, y, r * 0.885, ([[0, 0.21], [0.33, 0.4], [0.5, 0.71], [0.83, 0.9]] as [number, number][]).map(([a, b]) => [a, a + (b - a) * on]), t * (0.22 + energy * 0.9), r * 0.011, ink(rgb, 0.55));
    if (built >= 1) dashes(ctx, x, y, r * 0.855, [[0.05, 0.3], [0.62, 0.8]], -t * (0.34 + energy * 1.2), 1, ink(rgb, 0.35));
  } else {
    arc(ctx, x, y, r * 0.92, 0, TAU, 1, ink(rgb, 0.45));
  }
  coils(ctx, x, y, r * (small ? 0.52 : 0.68), r * 0.82, small ? 6 : 10, rgb, t * (1.4 + energy * 4), energy, small ? t * 0.25 : 0, built);
  arc(ctx, x, y, r * (small ? 0.42 : 0.635), -TAU / 4, -TAU / 4 + TAU * settle(built * 1.3 - 0.3), small ? 1 : 1.5, ink(rgb, 0.5 + energy * 0.4));
  if (small) {
    ctx.beginPath();
    ctx.arc(x, y, r * (0.2 + beat * 0.03 + energy * 0.08), 0, TAU);
    ctx.fillStyle = ink(rgb, 0.95);
    ctx.fill();
  }
}
