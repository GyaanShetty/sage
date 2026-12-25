"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * A canvas that only works while someone can see it.
 *
 * It stops when it scrolls off, when the tab is hidden, and for good after one
 * frame when the reader has asked for less motion. Colours come from the
 * stylesheet, so a drawing cannot drift from the page it sits in.
 */

export interface Frame {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds since the first frame. Frozen at a settled value when still. */
  t: number;
  still: boolean;
  /** Pointer in CSS pixels, or null when it is somewhere else. */
  at: { x: number; y: number } | null;
  ink: (name: string) => string;
}

export function useCanvas(draw: (f: Frame) => void, opts: { fps?: number } = {}): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const repaint = useRef<() => void>(() => {});
  const { fps = 60 } = opts;

  useEffect(() => {
    const canvas = ref.current, g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cache = new Map<string, string>();
    const style = getComputedStyle(document.documentElement);
    const ink = (name: string) => {
      let v = cache.get(name);
      if (v === undefined) { v = style.getPropertyValue(`--f-${name}`).trim(); cache.set(name, v); }
      return v;
    };

    let w = 0, h = 0, raf = 0, last = 0, begun = 0, seen = false;
    let at: Frame["at"] = null;
    const paint = (now: number) => {
      if (!w || !h) return;
      begun ||= now;
      g.clearRect(0, 0, w, h);
      g.globalAlpha = 1;
      drawRef.current({ g, w, h, t: still ? 60 : (now - begun) / 1000, still, at, ink });
      g.globalAlpha = 1;
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 1000 / fps - 2) return;
      last = now;
      paint(now);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (still) paint(performance.now());
      else if (seen && !document.hidden) raf = requestAnimationFrame(loop);
    };
    repaint.current = () => { if (still) paint(performance.now()); };

    const size = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = box.width; h = box.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(performance.now());
    });
    size.observe(canvas);
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    view.observe(canvas);
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      at = { x: e.clientX - box.left, y: e.clientY - box.top };
      if (still) paint(performance.now());
    };
    const leave = () => { at = null; if (still) paint(performance.now()); };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerdown", move);
    canvas.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", run);
    return () => {
      cancelAnimationFrame(raf); size.disconnect(); view.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerdown", move);
      canvas.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", run);
    };
  }, [fps]);

  // New data on a page that is not animating still has to be drawn.
  useEffect(() => { repaint.current(); });
  return ref;
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** Fast out of the gate, long settle. */
export const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 4);
