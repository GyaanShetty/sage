import { arc, glow, ink, TAU, ticks } from "@/features/reactor/draw";

/**
 * What an empty page is showing while it waits.
 *
 * One each for the ways of waiting: something may arrive (radar), something
 * will come round again (orbits), something is yours to make (plotter), or
 * something runs by itself (gyro).
 */
export type Sight = "radar" | "orbits" | "plotter" | "gyro";
type Draw = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, rgb: string, w: number, h: number, font: string) => void;

const line = (ctx: CanvasRenderingContext2D, pts: [number, number][], style: string, width = 1) => {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath();
  pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  ctx.stroke();
};
const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, style: string) => { ctx.fillStyle = style; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

const radar: Draw = (ctx, x, y, r, t, rgb) => {
  const at = (t * 0.55) % TAU;
  // The afterglow behind the line, fading over a quarter turn.
  const wake = ctx.createConicGradient(at, x, y);
  wake.addColorStop(0, ink(rgb, 0)); wake.addColorStop(0.78, ink(rgb, 0)); wake.addColorStop(1, ink(rgb, 0.24));
  ctx.fillStyle = wake;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  for (let i = 1; i <= 5; i++) arc(ctx, x, y, (r * i) / 5, 0, TAU, 1, ink(rgb, i === 5 ? 0.42 : 0.2));
  ticks(ctx, x, y, r * 0.8, 120, 5, rgb, at, 0.28, 0.9);
  line(ctx, [[x - r, y], [x + r, y]], ink(rgb, 0.18));
  line(ctx, [[x, y - r], [x, y + r]], ink(rgb, 0.18));
  line(ctx, [[x + Math.cos(at) * r * 0.2, y + Math.sin(at) * r * 0.2], [x + Math.cos(at) * r, y + Math.sin(at) * r]], ink(rgb, 0.85));
};

const orbits: Draw = (ctx, x, y, r, t, rgb) => {
  const paths = [[1, 0.36, -0.32, 0.17, 0], [0.86, 0.5, 0.5, -0.24, 2.1], [0.72, 0.3, 1.25, 0.33, 4], [0.94, 0.62, 2.1, -0.13, 1.1], [0.6, 0.44, 2.75, 0.42, 5.2]];
  for (const [size, flat, tilt, speed, from] of paths) {
    const a = r * size, b = a * flat, c = Math.cos(tilt), s = Math.sin(tilt);
    const on = (k: number): [number, number] => [x + Math.cos(k) * a * c - Math.sin(k) * b * s, y + Math.cos(k) * a * s + Math.sin(k) * b * c];
    ctx.strokeStyle = ink(rgb, 0.2); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, y, a, b, tilt, 0, TAU); ctx.stroke();
    for (let i = 0; i < 48; i++) { const [p, q] = on((i / 48) * TAU); dot(ctx, p, q, i % 12 ? 0.8 : 1.8, ink(rgb, i % 12 ? 0.3 : 0.6)); }
    const at = from + t * speed, back = -Math.sign(speed) * 0.05;
    for (let i = 0; i < 22; i++) line(ctx, [on(at + back * i), on(at + back * (i + 1))], ink(rgb, 0.85 * (1 - i / 22) ** 1.6), 2);
    const [p, q] = on(at);
    glow(ctx, p, q, 16, rgb, 0.45); dot(ctx, p, q, 3.2, ink(rgb, 1));
  }
};

const plotter: Draw = (ctx, x, y, r, t, rgb, w, h, font) => {
  const gap = 46;
  ctx.strokeStyle = ink(rgb, 0.24); ctx.lineWidth = 1; ctx.beginPath();
  for (let p = (x % gap) - gap; p < w + gap; p += gap) for (let q = (y % gap) - gap; q < h + gap; q += gap) { ctx.moveTo(p - 3, q); ctx.lineTo(p + 3, q); ctx.moveTo(p, q - 3); ctx.lineTo(p, q + 3); }
  ctx.stroke();
  // A closed curve that never quite repeats the last one.
  const wide = Math.min(w * 0.46, r * 1.55), tall = h * 0.43;
  const pen = (k: number): [number, number] => [x + Math.cos(k) * wide * (0.86 + 0.14 * Math.cos(k * 3.02)), y + Math.sin(k) * tall * (0.86 + 0.14 * Math.sin(k * 5.01))];
  const at = t * 0.34, n = 230;
  for (let i = 0; i < n; i++) line(ctx, [pen(at - i * 0.05), pen(at - (i + 1) * 0.05)], ink(rgb, 0.62 * (1 - i / n)), 1.2);
  const [p, q] = pen(at);
  ctx.setLineDash([2, 5]);
  line(ctx, [[0, q], [w, q]], ink(rgb, 0.4)); line(ctx, [[p, 0], [p, h]], ink(rgb, 0.4));
  ctx.setLineDash([]);
  ctx.strokeStyle = ink(rgb, 0.95); ctx.strokeRect(p - 6, q - 6, 12, 12);
  dot(ctx, p, q, 2, ink(rgb, 1));
  ctx.fillStyle = ink(rgb, 0.85); ctx.font = `12px ${font}`;
  ctx.fillText(`${(p - x).toFixed(0)}, ${(y - q).toFixed(0)}`, Math.min(p + 14, w - 84), Math.max(q - 12, 14));
};

const gyro: Draw = (ctx, x, y, r, t, rgb) => {
  arc(ctx, x, y, r, 0, TAU, 1, ink(rgb, 0.3));
  ticks(ctx, x, y, r * 0.97, 180, 6, rgb, t * 0.2, 0.22, 0.9);
  // Three rings, each hung inside the last and turning on its own axis.
  for (let k = 0; k < 3; k++) {
    const size = r * (0.9 - k * 0.13), a = t * (0.32 + k * 0.13) + k * 1.3, b = 0.5 + 0.42 * Math.sin(t * 0.21 + k * 2);
    const at = (m: number, thick: number): [number, number, number] => {
      let px = Math.cos(m) * size, py = Math.sin(m) * size, pz = thick;
      if (k % 2) [py, pz] = [py * Math.cos(a) - pz * Math.sin(a), py * Math.sin(a) + pz * Math.cos(a)];
      else [px, pz] = [px * Math.cos(a) + pz * Math.sin(a), -px * Math.sin(a) + pz * Math.cos(a)];
      [px, py] = [px * Math.cos(b) - py * Math.sin(b), px * Math.sin(b) + py * Math.cos(b)];
      return [x + px, y + py, pz / size];
    };
    const deep = r * 0.045;
    for (let i = 0; i < 96; i++) {
      const m = (i / 96) * TAU, m2 = ((i + 1) / 96) * TAU;
      const [ax, ay, z] = at(m, -deep), [bx, by] = at(m2, -deep), [cx, cy] = at(m, deep), [dx, dy] = at(m2, deep);
      const near = 0.14 + 0.62 * ((z + 1) / 2) ** 2;
      line(ctx, [[ax, ay], [bx, by]], ink(rgb, near)); line(ctx, [[cx, cy], [dx, dy]], ink(rgb, near));
      if (i % 4 === 0) line(ctx, [[ax, ay], [cx, cy]], ink(rgb, near * (i % 24 ? 0.6 : 1.3)));
    }
  }
};

export const SIGHTS: Record<Sight, Draw> = { radar, orbits, plotter, gyro };
