"use client";

import { isCalm } from "@/lib/ease";
import { useEffect, useRef, type RefObject } from "react";

/**
 * One way to run a moving canvas.
 *
 * Sized to its box at the screen's own density, stopped when it is off the
 * screen or the tab is hidden, and drawn once and left alone for anybody who
 * has asked for less motion. Every picture in the app needs all four and each
 * had its own copy of two or three of them.
 */

export interface Frame {
  ctx: CanvasRenderingContext2D;
  /** CSS pixels. The context is already scaled. */
  w: number;
  h: number;
  /** Seconds since it started, standing still under reduced motion. */
  t: number;
  /** Seconds since the last frame. */
  dt: number;
  still: boolean;
  /** The family the canvas inherits, for anything it writes. */
  font: string;
}

/** A moment worth freezing on when nothing is allowed to move. */
const POSE = 3.2;

export function useCanvas(
  ref: RefObject<HTMLCanvasElement | null>,
  draw: (f: Frame) => void,
  opts: { fps?: number; redraw?: unknown } = {},
): void {
  const { fps = 60, redraw } = opts;
  const paint = useRef(draw);
  paint.current = draw;
  const again = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, raf = 0, seen = true, last = 0, t = 0, font = "monospace";

    const frame = (dt: number) => {
      // Effects are cleaned up a moment after the element has gone.
      if (!w || !h || !cv.isConnected) return;
      const dpr = cv.width / w;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      paint.current({ ctx, w, h, t: isCalm() ? POSE : t, dt, still: isCalm(), font });
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const gap = now - last;
      // A little under the budget, or a 60Hz screen asked for 60 gets 30.
      if (gap < 1000 / fps - 4) return;
      last = now;
      const dt = Math.min(0.1, gap / 1000);
      t += dt;
      frame(dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (isCalm()) { frame(0); return; }
      if (seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    again.current = () => { if (isCalm()) frame(0); };

    const size = () => {
      // Layout size, not the painted one: something animating in with a scale
      // would otherwise be measured small and stay blurred.
      w = cv.clientWidth; h = cv.clientHeight;
      font = getComputedStyle(cv).fontFamily;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      frame(0);
    };
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    io.observe(cv);
    document.addEventListener("visibilitychange", run);
    calm.addEventListener("change", run);
    window.addEventListener("sage:ease", run);
    size();
    run();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", run);
      calm.removeEventListener("change", run);
      window.removeEventListener("sage:ease", run);
    };
  }, [ref, fps]);

  // Standing still, new data still has to reach the picture.
  useEffect(() => { again.current(); }, [redraw]);
}
