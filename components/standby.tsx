"use client";

import { useRef } from "react";
import { useCanvas } from "@/lib/use-canvas";
import { useEnergy } from "./reactor";
import { SIGHTS, type Sight } from "./sights";
import "./page.css";

/**
 * An empty page, still switched on.
 *
 * An instrument with nothing on it, and in the middle what would put something
 * there.
 */
export function Standby({ title, children, actions, sight = "radar" }: { title: string; children?: React.ReactNode; actions?: React.ReactNode; sight?: Sight }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const step = useEnergy(0);

  useCanvas(ref, ({ ctx, w, h, t, dt, font }) => {
    const { rgb } = step(dt);
    const x = w / 2, y = h / 2, r = Math.max(h * 0.62, Math.min(w * 0.46, h * 0.95));
    SIGHTS[sight](ctx, x, y, r, t, rgb, w, h, font);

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
