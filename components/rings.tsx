"use client";

import { useRef } from "react";
import { useCanvas } from "@/lib/use-canvas";
import { useEnergy } from "./reactor";
import { dashes, glow, ink, TAU, ticks, type Ctx } from "@/features/reactor/draw";
import "./page.css";

/** How one cell of a ring is lit. `wait` is due and not done yet, so it breathes. */
export type Lit = "on" | "dim" | "wait" | "down" | "none";

const DOWN = "229 72 77";
const PALE = "236 236 236";
/** Left open at the top, so the start of a ring and its end can be told apart. */
const MOUTH = 0.05 * TAU;

function cell(ctx: Ctx, x: number, y: number, inner: number, outer: number, from: number, to: number) {
  ctx.beginPath();
  ctx.arc(x, y, outer, from, to);
  ctx.arc(x, y, inner, to, from, true);
  ctx.closePath();
}

/**
 * Rings of cells around a figure.
 *
 * Each ring is one thing and each cell is one of its days or parts, read
 * clockwise from the top. It charges up once when it arrives and then only what
 * is waiting or broken moves.
 */
export function Rings({ rings, label, children, className = "", hot }: {
  rings: Lit[][]; label: string; children?: React.ReactNode; className?: string;
  /** The ring being pointed at somewhere else on the page. */
  hot?: number | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const step = useEnergy(0.1);

  useCanvas(ref, ({ ctx, w, h, t, dt }) => {
    const { rgb } = step(dt);
    const x = w / 2, y = h / 2, r = Math.min(w, h) / 2;
    glow(ctx, x, y, r * 0.62, rgb, 0.12);
    ticks(ctx, x, y, r * 0.945, 96, r * 0.028, rgb, (t * 0.7) % TAU, 0.16, 0.95);
    dashes(ctx, x, y, r * 0.915, [[0, 0.18], [0.3, 0.36], [0.52, 0.74]], t * 0.16, Math.max(1, r * 0.008), ink(rgb, 0.5));

    const top = r * 0.875, floor = r * 0.44;
    const band = Math.min(r * 0.13, (top - floor) / Math.max(1, rings.length));
    const charged = Math.min(1, t / 1.15);
    const eased = 1 - (1 - charged) ** 3;
    const breath = 0.5 + 0.5 * Math.sin(t * 3.4);

    rings.forEach((cells, i) => {
      const outer = top - i * band, inner = outer - band * 0.72;
      const span = (TAU - MOUTH) / Math.max(1, cells.length);
      const gap = Math.min(span * 0.22, 2.4 / inner);
      const faded = hot != null && hot !== i;
      cells.forEach((lit, k) => {
        const from = -TAU / 4 + MOUTH / 2 + k * span + gap / 2;
        cell(ctx, x, y, inner, outer, from, from + span - gap);
        const here = k / cells.length <= eased;
        const k2 = faded ? 0.35 : 1;
        if (!here || lit === "none") { ctx.fillStyle = ink(rgb, 0.075 * k2); ctx.fill(); return; }
        if (lit === "on") ctx.fillStyle = ink(rgb, 0.82 * k2);
        else if (lit === "dim") ctx.fillStyle = ink(rgb, 0.3 * k2);
        else if (lit === "down") ctx.fillStyle = ink(DOWN, (0.7 + breath * 0.3) * k2);
        else ctx.fillStyle = ink(PALE, (0.12 + breath * 0.4) * k2);
        ctx.fill();
      });
    });
    ctx.beginPath();
    ctx.arc(x, y, r * 0.4, 0, TAU);
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(rgb, 0.4);
    ctx.stroke();
    dashes(ctx, x, y, r * 0.375, [[0, 0.12], [0.5, 0.62]], -t * 0.3, 1.5, ink(rgb, 0.75));
  }, { redraw: rings });

  return (
    <div className={`rings ${className}`}>
      <canvas ref={ref} role="img" aria-label={label} />
      <div className="rings-in">{children}</div>
    </div>
  );
}
