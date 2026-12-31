"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { EASE_EVENT, isCalm } from "@/lib/ease";
import { Glyphs } from "./engine";
import type { Area, Picture } from "./shapes";

interface Opts {
  /** Where the picture stands, given the box. */
  area: (w: number, h: number) => Area;
  /** The width of a character. */
  cell: number;
  /** Told when it can draw, once. */
  onReady?: (g: Glyphs) => void;
}

/**
 * Keeps a canvas of characters in a box: sized to it, stopped when nobody can
 * see it, still for anybody who asked for less motion, and set in larger type
 * on a machine that can't keep up.
 *
 * `ok` is false when this browser can't draw it at all.
 */
export function useGlyphs(host: RefObject<HTMLElement | null>, opts: Opts) {
  const [ok, setOk] = useState<boolean | null>(null), g = useRef<Glyphs | null>(null), o = useRef(opts), kick = useRef(() => {}), fit = useRef(() => {});
  o.current = opts;

  useEffect(() => {
    const box = host.current; if (!box) return;
    // Made here and not in the markup, so a page that comes back gets a new one.
    const cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); box.prepend(cv);
    let raf = 0, last = 0, gone = false, seen = true, w = 0, h = 0, coarse = 1, slow = 0, frames = 0, since = 0, quick = 0;
    const size = () => { const s = g.current; w = box.clientWidth; h = box.clientHeight; if (s && w && h) s.size(w, h, Math.min(window.devicePixelRatio || 1, 2), o.current.cell * coarse, o.current.area(w, h)); };
    const fail = () => { if (gone) return; cancelAnimationFrame(raf); setOk(false); };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = g.current; if (!s) return;
      if (s.lost) { fail(); return; }
      if (isCalm()) { cancelAnimationFrame(raf); s.still(); return; }
      // Two bad seconds together, and the type gets bigger: fewer squares, less to work out.
      if (++frames >= 60) { const each = (now - since) / frames; if (since && each > 36 && each < 400) { if (++slow > 1 && coarse < 1.9) { coarse *= 1.32; slow = 0; size(); } } else slow = 0; frames = 0; since = now; }
      const fast = s.busy || now < quick;
      if (now - last < (fast ? 1000 / 60 : 1000 / 26) - 4) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      try { s.tick(dt); } catch { fail(); }
    };
    const run = () => { cancelAnimationFrame(raf); frames = 0; since = 0; slow = 0; if (gone || !g.current) return; if (isCalm()) g.current.still(); else if (seen && !document.hidden) raf = requestAnimationFrame(loop); };
    const point = (e: PointerEvent) => {
      const s = g.current; if (!s || isCalm()) return;
      const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      Object.assign(s.pointer, inside ? { x, y, u: x / r.width, v: y / r.height, on: e.pointerType === "mouse" || s.pointer.on } : { x: -999, y: -999 });
      quick = performance.now() + 900;
    };
    const lift = (e: PointerEvent) => { if (g.current && e.pointerType !== "mouse") Object.assign(g.current.pointer, { x: -999, y: -999 }); };
    fit.current = () => { size(); if (isCalm()) g.current?.still(); };
    kick.current = () => { quick = performance.now() + 1500; if (isCalm()) g.current?.still(); };

    const ro = new ResizeObserver(() => fit.current()), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { rootMargin: "40px" });
    void Glyphs.on(cv).then((s) => {
      if (gone) { s?.end(); return; }
      if (!s) { fail(); return; }
      g.current = s; size(); setOk(true); ro.observe(box); io.observe(box); o.current.onReady?.(s); run();
    });
    window.addEventListener("pointermove", point, { passive: true }); window.addEventListener("pointerup", lift); window.addEventListener("pointercancel", lift);
    document.addEventListener("visibilitychange", run); window.addEventListener(EASE_EVENT, run);
    return () => {
      gone = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      window.removeEventListener("pointermove", point); window.removeEventListener("pointerup", lift); window.removeEventListener("pointercancel", lift);
      document.removeEventListener("visibilitychange", run); window.removeEventListener(EASE_EVENT, run);
      g.current?.end(); g.current = null; cv.remove();
    };
  }, [host]);
  useEffect(() => fit.current(), [opts.cell]);

  /** Turn into this one, in whatever way this person has asked things to move. */
  const show = useCallback(async (p: Picture, secs?: number) => {
    const s = g.current; if (!s) return false;
    const done = await s.to(p, { secs, still: isCalm() }); kick.current(); return done;
  }, []);
  return { ok, g, show };
}
