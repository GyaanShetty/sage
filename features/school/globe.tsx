"use client";

import { useMemo } from "react";
import { Scene, type Shot } from "@/components/scene";
import { LESSONS, minutesOf, UNITS } from "@/core/school/course";
import type { Held } from "@/core/school/memory";
import { arc, ink, reactor, TAU } from "@/features/reactor/draw";

interface Star { id: string; title: string; unit: number; x: number; y: number; z: number }

/** Each unit is a slice of the globe, its lessons climbing through it in a zigzag. */
const STARS: Star[] = LESSONS.map((l) => {
  const u = UNITS.findIndex((x) => x.id === l.unit), mine = LESSONS.filter((x) => x.unit === l.unit), i = mine.findIndex((x) => x.id === l.id), n = mine.length;
  const lat = ((i + 0.5) / n - 0.5) * 1.95, lon = ((u + 0.5 + (i % 2 ? 0.19 : -0.19)) / UNITS.length) * TAU;
  return { id: l.id, title: l.title, unit: u, x: Math.cos(lat) * Math.cos(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.sin(lon) };
});
const BY = new Map(STARS.map((s) => [s.id, s]));
const LINKS = LESSONS.flatMap((l) => l.after.map((a) => [BY.get(a)!, BY.get(l.id)!] as const));

export type State = "due" | "held" | "next" | "open" | "shut";

/** What a lesson is to him right now. `open` has its groundwork laid; `shut` hasn't, and can still be read. */
export function stateOf(id: string, held: Map<string, Held>, next: string | null, now = Date.now()): State {
  const h = held.get(id);
  if (h && Date.parse(h.due) <= now) return "due";
  if (h?.passed) return "held";
  if (id === next) return "next";
  return LESSONS.find((l) => l.id === id)!.after.every((a) => held.get(a)?.passed) ? "open" : "shut";
}
export const SAYS: Record<State, string> = { due: "slipping, look again", held: "you know this", next: "next for you", open: "ready to learn", shut: "leans on something you haven't done" };

/**
 * The course as a globe of stars.
 *
 * A star is a lesson, and a line runs from what it leans on. What you know is
 * lit, what you are losing blinks, and it goes dark again if you leave it.
 */
export function Globe({ held, next, learned, focus, open }: { held: Map<string, Held>; next: string | null; learned: number; focus: string | null; open: (id: string) => void }) {
  const states = useMemo(() => new Map(STARS.map((s) => [s.id, stateOf(s.id, held, next)])), [held, next]);
  const face = BY.get(focus ?? next ?? "share");

  const draw = ({ ctx, at, w, h, t, rgb, energy, spot, hot, font }: Shot) => {
    const c = at(0, 0, 0), ring = (y: number, r: number, a: number, dash: number[] = []) => {
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) { const p = at(Math.cos((i / 72) * TAU) * r, y, Math.sin((i / 72) * TAU) * r); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      ctx.setLineDash(dash); ctx.lineWidth = 1; ctx.strokeStyle = ink(rgb, a); ctx.stroke(); ctx.setLineDash([]);
    };
    for (const lat of [-0.84, -0.42, 0, 0.42, 0.84]) ring(Math.sin(lat), Math.cos(lat), lat ? 0.09 : 0.22);
    for (let u = 0; u < UNITS.length; u++) {
      const a = (u / UNITS.length) * TAU;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const l = (i / 24 - 0.5) * 2.3, p = at(Math.cos(l) * Math.cos(a), Math.sin(l), Math.cos(l) * Math.sin(a)); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      ctx.lineWidth = 1; ctx.strokeStyle = ink(rgb, 0.07); ctx.stroke();
    }
    // Two gyro rings outside it, tilted, with ticks.
    for (const [r, tilt, speed] of [[1.2, 0.36, 0.1], [1.29, -0.28, -0.07]] as const) {
      for (let i = 0; i < 96; i++) {
        const a = (i / 96) * TAU + t * speed, big = i % 8 === 0, put = (q: number) => at(Math.cos(a) * q, Math.sin(a) * q * Math.sin(tilt), Math.sin(a) * q * Math.cos(tilt));
        const p = put(r), o = put(r + (big ? 0.05 : 0.02));
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(o.x, o.y); ctx.strokeStyle = ink(rgb, (p.z > 0 ? 0.35 : 1) * (big ? 0.7 : 0.36)); ctx.stroke();
      }
    }

    // The core: how much of the course is in it.
    const R = Math.min(w, h) * 0.105;
    reactor(ctx, c.x, c.y, R, t, 0.12 + energy * 0.5 + (learned / LESSONS.length) * 0.4, rgb, 1);
    arc(ctx, c.x, c.y, R * 1.18, -TAU / 4, -TAU / 4 + (learned / LESSONS.length) * TAU, 2, ink(rgb, 0.95));

    for (const [a, b] of LINKS) {
      const lit = states.get(a.id) === "held" && states.get(b.id) === "held", near = hot === a.id || hot === b.id;
      // Bowed outward, so a line across the globe goes over it and not through the core.
      const m = { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }, k = 1.12 / Math.max(0.35, Math.hypot(m.x, m.y, m.z));
      const p = at(a.x, a.y, a.z), q = at(m.x * k, m.y * k, m.z * k), r = at(b.x, b.y, b.z), back = (p.z + r.z) / 2 > 0.15;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(2 * q.x - (p.x + r.x) / 2, 2 * q.y - (p.y + r.y) / 2, r.x, r.y);
      ctx.lineWidth = near ? 1.6 : 1; ctx.strokeStyle = near ? ink(rgb, 0.95) : lit ? ink(rgb, back ? 0.2 : 0.55) : `rgb(200 200 200 / ${back ? 0.06 : 0.17})`; ctx.stroke();
      if (lit || near) { const f = (t * 0.35 + a.x) % 1, g = 1 - f, X = g * g * p.x + 2 * g * f * (2 * q.x - (p.x + r.x) / 2) + f * f * r.x, Y = g * g * p.y + 2 * g * f * (2 * q.y - (p.y + r.y) / 2) + f * f * r.y; ctx.beginPath(); ctx.arc(X, Y, 1.5, 0, TAU); ctx.fillStyle = ink(rgb, back ? 0.3 : 0.95); ctx.fill(); }
    }

    ctx.font = `12px ${font}`; ctx.textBaseline = "middle";
    const boxes: { x: number; y: number; w: number }[] = [];
    const flat = STARS.map((s) => ({ s, p: at(s.x, s.y, s.z), st: states.get(s.id)! })).sort((a, b) => b.p.z - a.p.z);
    for (const { s, p, st } of flat) {
      const front = p.z < 0.1, dim = front ? 1 : 0.28, size = (st === "held" || st === "due" ? 4.6 : 3.6) * (p.s / c.s), on = hot === s.id || focus === s.id;
      if (st === "held" || st === "next") {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 4.5); g.addColorStop(0, ink(rgb, 0.5 * dim)); g.addColorStop(1, ink(rgb, 0)); ctx.fillStyle = g; ctx.fillRect(p.x - size * 5, p.y - size * 5, size * 10, size * 10);
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, TAU);
      if (st === "held") { ctx.fillStyle = ink(rgb, dim); ctx.fill(); }
      else if (st === "due") { ctx.fillStyle = `rgb(255 255 255 / ${dim * (0.45 + 0.55 * Math.abs(Math.sin(t * 2.6)))})`; ctx.fill(); }
      else { ctx.fillStyle = "rgb(8 10 13 / .9)"; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = st === "shut" ? `rgb(200 200 200 / ${0.34 * dim})` : ink(rgb, dim); ctx.stroke(); }
      if (st === "next" || on) {
        const q = size + 6 + Math.sin(t * 2.4) * 1.4;
        for (let i = 0; i < 4; i++) arc(ctx, p.x, p.y, q, t * 0.9 + (i * TAU) / 4, t * 0.9 + (i * TAU) / 4 + 0.75, 1.5, ink(rgb, dim));
      }
      if (front) spot(s.id, p.x, p.y, size + 8);
      const name = on || st === "next" || st === "due" || (front && p.z < -0.45 && w > 560);
      if (!name || !front) continue;
      const wide = ctx.measureText(s.title).width, x = p.x + size + 8;
      if (!on && boxes.some((b) => Math.abs(b.y - p.y) < 14 && x < b.x + b.w + 6 && b.x < x + wide + 6)) continue;
      boxes.push({ x, y: p.y, w: wide });
      ctx.lineWidth = 3; ctx.strokeStyle = "rgb(8 10 13 / .85)"; ctx.strokeText(s.title, x, p.y);
      ctx.fillStyle = on || st === "next" ? ink(rgb, 1) : "rgb(220 220 220 / .85)"; ctx.fillText(s.title, x, p.y);
    }
    // The unit you are looking at, named over the pole.
    ctx.textAlign = "center";
    UNITS.forEach((u, i) => {
      const a = ((i + 0.5) / UNITS.length) * TAU, p = at(Math.cos(a) * 0.5, 1.02, Math.sin(a) * 0.5);
      if (p.z > -0.02) return;
      ctx.fillStyle = `rgb(220 220 220 / ${Math.min(0.9, -p.z * 1.9)})`; ctx.fillText(u.title, p.x, p.y);
    });
    ctx.textAlign = "left";
  };

  return (
    <Scene
      className="ms-globe" label={`The course as a globe: ${learned} of ${LESSONS.length} lessons lit. Every lesson is in the list beside it.`}
      draw={draw} onPick={open} pitch={0.2} dist={3.6} wide={2.75} tall={2.6} level={0.52} idle={0.7} face={face ? { x: face.x, z: face.z } : null} redraw={states}
      tip={(id) => { const l = LESSONS.find((x) => x.id === id); return l ? { title: l.title, detail: `${SAYS[states.get(id)!]}, ${minutesOf(l)} min` } : null; }}
    />
  );
}
