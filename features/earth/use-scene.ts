"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { isCalm } from "@/lib/ease";
import { Scene } from "./scene";

export interface Shot { scene: Scene; w: number; h: number; dpr: number; t: number; dt: number; still: boolean }

/**
 * Runs a scene: sized to its box, stopped when nobody can see it, drawn once
 * and left alone for anybody who asked for less motion.
 *
 * `false` means this browser can't draw it, and the page should show a picture.
 */
export function useScene(ref: RefObject<HTMLCanvasElement | null>, paint: (s: Shot) => void, { fps = 30, redraw }: { fps?: number; redraw?: unknown } = {}): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null), draw = useRef(paint), again = useRef(() => {}), rate = useRef(fps);
  draw.current = paint; rate.current = fps;

  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const s = Scene.on(cv);
    if (!s) { setOk(false); return; }
    let raf = 0, last = 0, t = 0, seen = true, w = 0, h = 0, gone = false;
    const shot = (dt: number) => {
      if (!w || !h || s.lost || gone) return;
      const dpr = Math.min(window.devicePixelRatio || 1, w > 900 ? 1.5 : 2), still = isCalm();
      try { s.size(w, h, dpr); s.clear(); draw.current({ scene: s, w, h, dpr, t: still ? 3 : t, dt, still }); } catch { gone = true; setOk(false); }
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 1000 / rate.current - 4) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt; shot(dt);
    };
    const run = () => { cancelAnimationFrame(raf); if (gone) return; if (isCalm()) { raf = requestAnimationFrame(() => shot(1)); return; } if (seen && !document.hidden) raf = requestAnimationFrame(loop); };
    const size = new ResizeObserver(() => { w = cv.clientWidth; h = cv.clientHeight; shot(0); });
    const look = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { rootMargin: "60px" });
    size.observe(cv); look.observe(cv); document.addEventListener("visibilitychange", run);
    const lost = () => { gone = true; setOk(false); };
    cv.addEventListener("webglcontextlost", lost);
    again.current = () => { if (isCalm()) run(); };

    const late = () => again.current();
    void s.load("day", "/earth/day.webp").then((y) => { if (y && !gone) { setOk(true); late(); } else if (!gone) setOk(false); });
    void s.load("night", "/earth/night.webp").then(late);
    run();
    return () => { gone = true; cancelAnimationFrame(raf); size.disconnect(); look.disconnect(); document.removeEventListener("visibilitychange", run); cv.removeEventListener("webglcontextlost", lost); s.end(); };
  }, [ref]);
  useEffect(() => again.current(), [redraw]);
  return ok;
}
