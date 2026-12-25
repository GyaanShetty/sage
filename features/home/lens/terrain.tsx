"use client";

/**
 * When he is at it.
 *
 * Half a year of activity as ground: weeks run left to right, the hours of the
 * day run from the back (midnight) to the front (midnight again), and the
 * height is how much happened. Late nights are a ridge at the back edge of the
 * picture; a dead fortnight is a valley straight through it.
 */

import { useMemo, useRef, useState } from "react";
import type { Ontology } from "@/core/home/read";
import { clamp, ease, useCanvas } from "../use-canvas";

const ROWS = 58, COLS = 156;

/** Cubic between four samples, so weeks and hours meet in slopes. */
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

function surface(ground: number[][]): { z: Float32Array; peak: number } {
  const W = ground.length, H = 24;
  // Square root, or one frantic evening flattens the other hundred and eighty.
  const at = (w: number, h: number) => Math.sqrt(ground[clamp(w, 0, W - 1)]?.[((h % H) + H) % H] ?? 0);
  const soft = (w: number, h: number) => (at(w, h) * 4 + at(w - 1, h) + at(w + 1, h) + at(w, h - 1) * 1.5 + at(w, h + 1) * 1.5) / 9;
  const z = new Float32Array(ROWS * COLS);
  let peak = 0;
  for (let r = 0; r < ROWS; r++) {
    const hy = (r / (ROWS - 1)) * (H - 1), h0 = Math.floor(hy), ht = hy - h0;
    for (let c = 0; c < COLS; c++) {
      const wx = (c / (COLS - 1)) * (W - 1), w0 = Math.floor(wx), wt = wx - w0;
      const col = [-1, 0, 1, 2].map((d) => cubic(soft(w0 - 1, h0 + d), soft(w0, h0 + d), soft(w0 + 1, h0 + d), soft(w0 + 2, h0 + d), wt));
      const v = Math.max(0, cubic(col[0], col[1], col[2], col[3], ht));
      z[r * COLS + c] = v; if (v > peak) peak = v;
    }
  }
  // The height is set by the busy hours, not by the single busiest: one import
  // that lands three hundred rows at noon would otherwise be the only hill.
  const sorted = Array.from(z).filter((v) => v > 0).sort((a, b) => a - b);
  return { z, peak: Math.min(peak, (sorted[Math.floor(sorted.length * 0.985)] ?? 0) * 1.15) };
}

const hourName = (h: number) => (h === 0 || h === 24 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} am` : `${h - 12} pm`);

export function TerrainLens({ data }: { data: Ontology }) {
  const { z, peak } = useMemo(() => surface(data.ground), [data.ground]);
  const total = useMemo(() => data.ground.flat().reduce((a, b) => a + b, 0), [data.ground]);
  const best = useMemo(() => {
    const by = Array.from({ length: 24 }, (_, h) => data.ground.reduce((a, wk) => a + wk[h], 0));
    return by.indexOf(Math.max(...by));
  }, [data.ground]);
  const [cell, setCell] = useState<{ week: number; hour: number; x: number; y: number } | null>(null);
  const held = useRef("");

  const ref = useCanvas(({ g, w, h, t, at, ink, still }) => {
    const narrow = w < 720;
    const steel = ink("steel"), bone = ink("bone"), dim = ink("steel-2"), ground = ink("panel"), pale = ink("ink-3");
    const top = h * (narrow ? 0.34 : 0.3), bottom = h * (narrow ? 0.93 : 0.84);
    const rise = ease((t - 0.1) / 1.8);
    const lift = h * (narrow ? 0.2 : 0.27);
    const yOf = (r: number) => top + (bottom - top) * Math.pow(r / (ROWS - 1), 1.35);
    const xOf = (r: number, c: number) => {
      const k = 0.62 + 0.52 * (r / (ROWS - 1));
      return w * (narrow ? 0.5 : 0.63) + (c / (COLS - 1) - 0.5) * w * (narrow ? 1 : 0.84) * k;
    };
    let hot = -1;
    if (at && total) {
      let d = 1e9;
      for (let r = 0; r < ROWS; r++) if (Math.abs(yOf(r) - at.y) < d) { d = Math.abs(yOf(r) - at.y); hot = r; }
    }
    for (let r = 0; r < ROWS; r++) {
      const breathe = still ? 1 : 1 + 0.03 * Math.sin(t * 0.7 + r * 0.35);
      const k = 0.55 + 0.75 * (r / (ROWS - 1));
      const y0 = yOf(r);
      const line = new Path2D();
      let high = 0;
      for (let c = 0; c < COLS; c++) {
        const v = peak ? Math.min(1.15, z[r * COLS + c] / peak) : 0;
        if (v > high) high = v;
        const x = xOf(r, c), y = y0 - v * lift * k * rise * breathe;
        if (c) line.lineTo(x, y); else line.moveTo(x, y);
      }
      // Each row hides what is behind it. That is the whole trick.
      const skirt = new Path2D(line);
      skirt.lineTo(xOf(r, COLS - 1), y0 + 14); skirt.lineTo(xOf(r, 0), y0 + 14); skirt.closePath();
      g.globalAlpha = 1; g.fillStyle = ground; g.fill(skirt);
      g.strokeStyle = r === hot ? bone : high > 0.62 ? steel : dim;
      g.lineWidth = r === hot ? 1.6 : 0.9;
      g.globalAlpha = (r === hot ? 1 : 0.3 + 0.6 * high) * (0.45 + 0.55 * (r / ROWS)) * clamp(t * 1.4 - r / ROWS * 0.5);
      g.stroke(line);
    }
    g.font = "500 11.5px " + getComputedStyle(g.canvas).fontFamily; g.fillStyle = pale; g.textAlign = "right";
    for (const hr of [6, 12, 18]) {
      const r = (hr / 23) * (ROWS - 1);
      g.globalAlpha = 0.9; g.fillText(hourName(hr), Math.min(w - 10, xOf(r, COLS - 1) - 8), yOf(r) - 5);
    }
    if (hot >= 0 && at) {
      const span = xOf(hot, COLS - 1) - xOf(hot, 0);
      const week = Math.round(clamp((at.x - xOf(hot, 0)) / span) * (data.ground.length - 1));
      const hour = Math.round((hot / (ROWS - 1)) * 23);
      const key = `${week}:${hour}`;
      if (key !== held.current) { held.current = key; const p = at; queueMicrotask(() => setCell({ week, hour, x: p.x, y: p.y })); }
    } else if (held.current) { held.current = ""; queueMicrotask(() => setCell(null)); }
  }, { fps: 40 });

  const ago = cell ? data.ground.length - 1 - cell.week : 0;
  const n = cell ? data.ground[cell.week]?.[cell.hour] ?? 0 : 0;
  return (
    <>
      <canvas ref={ref} className="hl-canvas" role="img" aria-label={total ? `${total} things over ${data.ground.length} weeks, most often around ${hourName(best)}.` : "No activity recorded yet."} />
      {cell && (
        <div className="hl-tip" style={{ left: cell.x, top: cell.y }} data-flip={cell.x > (ref.current?.clientWidth ?? 0) - 260 || undefined}>
          <b>{n ? `${n} thing${n === 1 ? "" : "s"}` : "Nothing"} around {hourName(cell.hour)}</b>
          <span>{ago === 0 ? "This week" : ago === 1 ? "Last week" : `${ago} weeks ago`}</span>
        </div>
      )}
      {!total && <p className="hl-none">Flat, because nothing has been logged in the last half year.</p>}
    </>
  );
}
