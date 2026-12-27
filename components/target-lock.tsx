"use client";

import { useEffect, useRef } from "react";
import "./target-lock.css";

const KEY = "sage-lock", WHAT = ".pane, .pg-box, .pd-roster button, .pd-lanes li, .as-list > li";
export const lockOn = (): boolean => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
/** Returns whether it is now on. */
export function toggleLock(): boolean {
  const to = !lockOn();
  try { localStorage.setItem(KEY, to ? "on" : "off"); } catch { /* this visit only */ }
  window.dispatchEvent(new Event("sage:lock"));
  return to;
}

/**
 * Four corners that fly to whatever the pointer is on and take hold of it.
 *
 * They are one set, moved, not a border on each box: the eye follows them from
 * one instrument to the next. For a mouse only, never for anyone who has asked
 * for less motion, and the loop stops the moment they are home.
 */
export function TargetLock() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!, fine = window.matchMedia("(hover: hover) and (pointer: fine)"), calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const marks = [...el.children] as HTMLElement[];
    // Left, top, right, bottom, each with a speed. A stiff spring, a little under-damped.
    const now = [0, 0, 0, 0], v = [0, 0, 0, 0], to = [0, 0, 0, 0];
    let on: Element | null = null, raf = 0, last = 0, grip = 0, seen = false, x = -1, y = -1, due = 0;
    const paint = () => {
      const [l, t, r, b] = now, g = grip * 4;
      [[l + g, t + g], [r - g, t + g], [r - g, b - g], [l + g, b - g]].forEach(([px, py], i) => { marks[i].style.transform = `translate3d(${px}px, ${py}px, 0) rotate(${i * 90}deg)`; });
    };
    const step = (at: number) => {
      const dt = Math.min(0.032, (at - last) / 1000 || 0.016); last = at;
      let moving = grip > 0.01;
      grip *= Math.exp(-dt * 12);
      for (let i = 0; i < 4; i++) {
        v[i] += ((to[i] - now[i]) * 420 - v[i] * 34) * dt; now[i] += v[i] * dt;
        if (Math.abs(to[i] - now[i]) > 0.3 || Math.abs(v[i]) > 4) moving = true; else { now[i] = to[i]; v[i] = 0; }
      }
      paint();
      raf = moving ? requestAnimationFrame(step) : 0;
    };
    const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
    const aim = (jump = false) => {
      if (!on?.isConnected) { drop(); return; }
      const r = on.getBoundingClientRect();
      // Something taller than the window is held by what of it can be seen.
      [r.left, Math.max(4, r.top), r.right, Math.min(innerHeight - 4, r.bottom)].forEach((n, i) => { to[i] = n; });
      if (to[3] - to[1] < 12) { drop(); return; }
      // Scrolling is not a new target, so the marks stay fixed to the box.
      if (jump) { for (let i = 0; i < 4; i++) { now[i] = to[i]; v[i] = 0; } paint(); return; }
      if (!seen) { seen = true; [-16, -16, 16, 16].forEach((d, i) => { now[i] = to[i] + d; v[i] = 0; }); el.dataset.on = ""; }
      run();
    };
    const drop = () => { on = null; seen = false; delete el.dataset.on; };
    const find = () => {
      due = 0;
      if (!fine.matches || calm.matches || !lockOn()) { if (on) drop(); return; }
      const hit = document.elementFromPoint(x, y)?.closest(WHAT) ?? null;
      if (hit === on) return;
      if (!hit) { drop(); return; }
      on = hit; aim();
    };
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; x = e.clientX; y = e.clientY; if (!due) due = requestAnimationFrame(find); };
    const scroll = () => { if (on) aim(true); };
    const press = () => { if (on) { grip = 1; run(); } };
    const away = () => { if (on) drop(); };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", press, { passive: true });
    document.addEventListener("scroll", scroll, { passive: true, capture: true });
    document.documentElement.addEventListener("pointerleave", away);
    window.addEventListener("resize", scroll); window.addEventListener("sage:lock", away);
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(due);
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerdown", press); document.removeEventListener("scroll", scroll, true);
      document.documentElement.removeEventListener("pointerleave", away);
      window.removeEventListener("resize", scroll); window.removeEventListener("sage:lock", away);
    };
  }, []);
  return <div ref={box} className="tlock" aria-hidden><i /><i /><i /><i /></div>;
}
