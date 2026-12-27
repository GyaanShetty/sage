"use client";

import { useEffect, useRef } from "react";
import { useCanvas } from "@/lib/use-canvas";
import { arcColour } from "@/lib/suit";
import { ink, TAU } from "@/features/reactor/draw";

const CELL = 11, SHADES = 7, DOWN = "229 72 77";

/**
 * A screen of upright strokes, cut longer where there is light.
 *
 * The light is a ring round the middle, blades turning off it, wherever the
 * pointer is, and a wave going out each time `wave` changes. A wave can go out
 * red, which is how a wrong password looks from across the room.
 */
export function Engraving({ wave, bad = false, radius = 0.3, narrow = radius, className }: {
  wave?: unknown; bad?: boolean;
  /** How far out the ring sits, as a share of the short side; `narrow` on a phone. */
  radius?: number; narrow?: number;
  className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = useRef({ rgb: "127 220 255", waves: [] as { at: number; bad: boolean }[], px: -1e4, py: -1e4, now: 0, bad });
  s.current.bad = bad;

  useEffect(() => {
    const l = s.current;
    l.rgb = arcColour();
    const move = (e: PointerEvent) => { l.px = e.clientX; l.py = e.clientY; };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  useEffect(() => { const l = s.current; l.waves = [...l.waves.slice(-4), { at: l.now, bad: l.bad }]; }, [wave]);

  useCanvas(ref, ({ ctx, w, h, t, still }) => {
    const l = s.current;
    l.now = t;
    l.waves = l.waves.filter((v) => t - v.at < 2.4);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * (w <= 640 ? narrow : radius);
    const calm = Array.from({ length: SHADES }, () => new Path2D()), hot = Array.from({ length: SHADES }, () => new Path2D());
    const rise = still ? 1 : Math.min(1, t / 1.6);

    for (let x = CELL / 2; x < w; x += CELL) {
      for (let y = CELL / 2; y < h; y += CELL) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / R;
        if (d > 0.5 + rise * 5) continue;
        const a = Math.atan2(dy, dx);
        let v = 0.08 + 0.8 * Math.exp(-((d - 1.1) ** 2) / 0.06);
        const blade = Math.cos(a * 3 - t * 0.35);
        if (blade > 0 && d > 1) v += 0.75 * blade ** 6 * Math.exp(-(d - 1) * 0.55);
        v += 0.09 * Math.sin(x * 0.021 + t * 0.6) * Math.sin(y * 0.017 - t * 0.4);
        const near = Math.hypot(x - l.px, y - l.py);
        if (near < 150) v += 0.4 * (1 - near / 150) ** 2;
        let red = 0;
        for (const p of l.waves) {
          const age = t - p.at, at = 1 + age * 2.6;
          const k = 0.75 * Math.exp(-((d - at) ** 2) / 0.05) * Math.max(0, 1 - age / 2.2);
          v += k; if (p.bad) red += k;
        }
        const shade = Math.min(SHADES - 1, Math.floor(Math.max(0, v) * SHADES));
        const len = 1.5 + Math.min(1, Math.max(0, v)) * (CELL - 3);
        (red > 0.12 ? hot : calm)[shade].rect(x, y - len / 2, 1.5, len);
      }
    }
    for (let i = 0; i < SHADES; i++) {
      const alpha = 0.12 + (i / (SHADES - 1)) * 0.8;
      ctx.fillStyle = ink(l.rgb, alpha); ctx.fill(calm[i]);
      ctx.fillStyle = ink(DOWN, alpha); ctx.fill(hot[i]);
    }
    // The middle is where the words go.
    const hole = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.02);
    hole.addColorStop(0, "rgb(0 0 0 / 1)"); hole.addColorStop(1, "rgb(0 0 0 / 0)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(cx, cy, R * 1.02, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }, { fps: 30 });

  return <canvas ref={ref} className={className} aria-hidden />;
}
