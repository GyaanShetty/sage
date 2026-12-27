"use client";

import { useRef } from "react";
import { useCanvas } from "@/lib/use-canvas";
import { useEnergy } from "./reactor";
import { arc, ink, TAU, ticks } from "@/features/reactor/draw";
import "./page.css";

/**
 * An empty page, still switched on.
 *
 * A slow sweep over a range scale with nothing on it, which is what an
 * instrument shows when there is nothing to show, and in the middle what would
 * put something there.
 */
export function Standby({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const step = useEnergy(0);

  useCanvas(ref, ({ ctx, w, h, t, dt }) => {
    const { rgb } = step(dt);
    const x = w / 2, y = h / 2, r = Math.max(h * 0.62, Math.min(w * 0.46, h * 0.95));
    const at = (t * 0.55) % TAU;

    // The afterglow behind the line, fading over a quarter turn.
    const wake = ctx.createConicGradient(at, x, y);
    wake.addColorStop(0, ink(rgb, 0));
    wake.addColorStop(0.78, ink(rgb, 0));
    wake.addColorStop(1, ink(rgb, 0.24));
    ctx.fillStyle = wake;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();

    for (let i = 1; i <= 5; i++) arc(ctx, x, y, (r * i) / 5, 0, TAU, 1, ink(rgb, i === 5 ? 0.42 : 0.2));
    ticks(ctx, x, y, r * 0.8, 120, 5, rgb, at, 0.28, 0.9);
    ctx.strokeStyle = ink(rgb, 0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - r, y + 0.5); ctx.lineTo(x + r, y + 0.5);
    ctx.moveTo(x + 0.5, y - r); ctx.lineTo(x + 0.5, y + r);
    ctx.stroke();
    ctx.strokeStyle = ink(rgb, 0.85);
    ctx.beginPath(); ctx.moveTo(x + Math.cos(at) * r * 0.2, y + Math.sin(at) * r * 0.2); ctx.lineTo(x + Math.cos(at) * r, y + Math.sin(at) * r); ctx.stroke();

    // Clear the middle so the words are never read through lines.
    const hole = ctx.createRadialGradient(x, y, 0, x, y, Math.min(260, r * 0.72));
    hole.addColorStop(0, "rgb(0 0 0 / 1)"); hole.addColorStop(0.62, "rgb(0 0 0 / .92)"); hole.addColorStop(1, "rgb(0 0 0 / 0)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = hole;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }, { fps: 30 });

  return (
    <div className="stby">
      <canvas ref={ref} aria-hidden />
      <div className="stby-in">
        <h2>{title}</h2>
        {children && <p>{children}</p>}
        {actions && <div className="stby-do">{actions}</div>}
      </div>
    </div>
  );
}
