"use client";

import { useEffect, useMemo, useState } from "react";
import { Scene, type Shot } from "@/components/scene";
import { block } from "@/components/solid";
import type { Card } from "@/core/products";
import { arc, ink, TAU } from "@/features/reactor/draw";

const hex = (h: string) => { const n = parseInt(h.trim().slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };
type P3 = [number, number, number];

/** What each sort of product looks like in light: three screens, a crate, a gyroscope, a stack of sheets. */
function shape(sort: Card["sort"], t: number): P3[][] {
  const rect = (w: number, h: number, z: number, y = 0): P3[] => [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z], [-w, y - h, z]];
  const circle = (r: number, tilt: number, spin: number): P3[] => Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU; const x = Math.cos(a) * r, y = Math.sin(a) * r * Math.sin(tilt), z = Math.sin(a) * r * Math.cos(tilt); return [x * Math.cos(spin) - y * Math.sin(spin), x * Math.sin(spin) + y * Math.cos(spin), z] as P3; });
  if (sort === "app") return [-0.2, 0, 0.2].flatMap((z, i) => [rect(0.42, 0.27, z, 0.02), [[-0.42, 0.21, z], [0.42, 0.21, z]] as P3[], ...(i === 0 ? [[[-0.34, 0.1, z], [0.1, 0.1, z]], [[-0.34, 0.0, z], [0.28, 0.0, z]], [[-0.34, -0.1, z], [-0.04, -0.1, z]]] as P3[][] : [])]);
  if (sort === "goods") {
    const r = 0.32, box: P3[][] = [];
    for (const y of [-r, r]) box.push([[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r], [-r, y, -r]]);
    for (const [x, z] of [[-r, -r], [r, -r], [r, r], [-r, r]]) box.push([[x, -r, z], [x, r, z]]);
    return [...box, [[-r, r, 0], [r, r, 0], [r, -r, 0], [-r, -r, 0], [-r, r, 0]], [[-0.08, r, -r], [-0.08, r, r]], [[0.08, r, -r], [0.08, r, r]]];
  }
  if (sort === "service") return [circle(0.42, 0.2, t * 0.5), circle(0.42, 1.2, -t * 0.4), circle(0.3, 0.7, t * 0.8), circle(0.17, 0, 0)];
  return Array.from({ length: 6 }, (_, i) => { const y = -0.22 + i * 0.09, s = 0.34, a = Math.sin(i * 1.7) * 0.12, c = Math.cos(a), d = Math.sin(a); return ([[-s, -s * 0.74], [s, -s * 0.74], [s, s * 0.74], [-s, s * 0.74], [-s, -s * 0.74]] as const).map(([x, z]) => [x * c - z * d, y, x * d + z * c] as P3); });
}

/**
 * One product on the plinth.
 *
 * Whatever is open orbits it: issues close in and red, ideas further out, the
 * ones being done now the brightest. Units in stock stand round the edge as
 * blocks. If it has gone down, the light goes red with it.
 */
export function Hologram({ of, hover, open }: { of: Card; hover: string | null; open: (id: string) => void }) {
  const [red, setRed] = useState("229 72 77");
  useEffect(() => { const v = getComputedStyle(document.documentElement).getPropertyValue("--down").trim(); if (v.startsWith("#")) setRed(hex(v)); }, []);
  const moons = useMemo(() => of.work.filter((w) => w.what !== "release" && w.lane !== "done").slice(0, 24).map((w, i) => ({ w, a: i * 2.399, r: (w.what === "issue" ? 0.72 : 0.98) + (i % 3) * 0.06, y: ((i % 5) - 2) * 0.1, v: w.what === "issue" ? 0.22 : -0.13 })), [of.work]);
  const down = of.uptime?.up === false, stock = of.trading.stock;

  const draw = ({ ctx, at, w, h, t, rgb: arcRgb, energy, spot, hot, still, font }: Shot) => {
    const rgb = down ? red : arcRgb, flick = still ? 1 : down ? (Math.sin(t * 17) > -0.7 ? 1 : 0.35) : 0.93 + Math.sin(t * 9) * 0.07;
    const ring = (r: number, y: number, a: number, dash: number[] = [], from = 0, to = TAU) => {
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) { const q = from + ((to - from) * i) / 64, p = at(Math.cos(q) * r, y, Math.sin(q) * r); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      ctx.setLineDash(dash); ctx.lineWidth = 1; ctx.strokeStyle = ink(rgb, a); ctx.stroke(); ctx.setLineDash([]);
    };
    // The plinth, and the cone of light coming off it.
    const base = -0.62, foot = at(0, base, 0), crown = at(0, 0.42, 0);
    ring(0.34, base, 0.9); ring(0.42, base, 0.4); ring(0.5, base, 0.5, [3, 7]); ring(0.72, base, 0.14); ring(1.04, base, 0.2);
    for (let i = 0; i < 4; i++) ring(0.6, base, 0.75, [], t * 0.4 + (i * TAU) / 4, t * 0.4 + (i * TAU) / 4 + 0.7);
    const l = at(-0.34, base, 0), wide = Math.abs(foot.x - l.x), g = ctx.createLinearGradient(0, foot.y, 0, crown.y);
    g.addColorStop(0, ink(rgb, 0.26 * flick)); g.addColorStop(1, ink(rgb, 0));
    ctx.beginPath(); ctx.moveTo(foot.x - wide, foot.y); ctx.lineTo(foot.x - wide * 1.75, crown.y); ctx.lineTo(foot.x + wide * 1.75, crown.y); ctx.lineTo(foot.x + wide, foot.y); ctx.closePath(); ctx.fillStyle = g; ctx.fill();

    // What is on the shelf.
    if (stock !== null && stock > 0) {
      const n = Math.min(24, stock), low = of.reorder !== undefined && stock <= of.reorder;
      Array.from({ length: n }, (_, i) => { const a = (i / 24) * TAU - t * 0.03; return { x: Math.cos(a) * 1.18, z: Math.sin(a) * 1.18 }; }).map((b) => ({ b, z: at(b.x, base, b.z).z })).sort((p, q) => q.z - p.z)
        .forEach(({ b }) => block(ctx, at, { ...b, half: 0.045, y0: base, y1: base + 0.1 }, { rgb: low ? red : rgb, a: 0.85 }));
    }

    // The thing itself, with a scan line going up through it.
    const bob = still ? 0 : Math.sin(t * 1.1) * 0.025, lines = shape(of.sort, still ? 0 : t), scan = still ? 9 : ((t * 0.45) % 1.4) - 0.6;
    for (const line of lines) {
      const p = line.map(([x, y, z]) => at(x, y + bob + 0.06, z)), near = p.reduce((a, q) => a + q.z, 0) / p.length < 0;
      ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      if (line.length > 4 && of.sort !== "service") { ctx.fillStyle = ink(rgb, 0.05 * flick); ctx.fill(); }
      ctx.lineWidth = near ? 1.6 : 1; ctx.strokeStyle = ink(rgb, (near ? 0.95 : 0.4) * flick); ctx.stroke();
      for (const [x, y, z] of line.slice(0, -1)) if (Math.abs(y - scan) < 0.05 && of.sort !== "service") { const q = at(x, y + bob + 0.06, z); ctx.beginPath(); ctx.arc(q.x, q.y, 2.4, 0, TAU); ctx.fillStyle = ink(rgb, 1); ctx.fill(); }
    }
    if (scan < 0.5) ring(0.46, scan + 0.06, 0.4 * (1 - Math.abs(scan)));

    ctx.font = `12px ${font}`; ctx.textBaseline = "middle";
    const taken: { x: number; y: number; w: number }[] = [];
    for (const r of [0.72, 0.98]) if (moons.some((m) => Math.abs(m.r - r) < 0.2)) ring(r, 0, 0.12);
    for (const { w: x, a, r, y, v } of moons) {
      const q = a + (still ? 0 : t * v), p = at(Math.cos(q) * r, y, Math.sin(q) * r), on = hot === x.id || hover === x.id, bug = x.what === "issue", front = p.z < 0.1;
      const size = (2.2 + x.gain * 0.9) * (p.s / Math.max(1, at(0, 0, 0).s)), c = bug ? red : rgb, k = (front ? 1 : 0.35) * (x.lane === "now" ? 1 : x.lane === "next" ? 0.7 : 0.45);
      ctx.beginPath();
      if (bug) { ctx.moveTo(p.x, p.y - size * 1.3); ctx.lineTo(p.x + size * 1.3, p.y); ctx.lineTo(p.x, p.y + size * 1.3); ctx.lineTo(p.x - size * 1.3, p.y); ctx.closePath(); } else ctx.arc(p.x, p.y, size, 0, TAU);
      ctx.fillStyle = ink(c, on ? 1 : k); ctx.fill();
      if (x.lane === "now" || on) for (let i = 0; i < 3; i++) arc(ctx, p.x, p.y, size + 5, t * 1.4 + (i * TAU) / 3, t * 1.4 + (i * TAU) / 3 + 1.1, 1.2, ink(c, on ? 1 : 0.7 * (front ? 1 : 0.4)));
      if (front) spot(x.id, p.x, p.y, size + 9);
      if (!on && !(x.lane === "now" && front && w > 480)) continue;
      const name = x.title.length > 34 ? `${x.title.slice(0, 33)}…` : x.title, len = ctx.measureText(name).width, left = p.x > w / 2 ? p.x + size + 10 : p.x - size - 10 - len, tx = Math.max(6, Math.min(w - len - 6, left));
      if (!on && taken.some((o) => Math.abs(o.y - p.y) < 15 && tx < o.x + o.w + 8 && o.x < tx + len + 8)) continue;
      taken.push({ x: tx, y: p.y, w: len });
      ctx.lineWidth = 3; ctx.strokeStyle = "rgb(8 10 13 / .9)"; ctx.strokeText(name, tx, p.y); ctx.fillStyle = on ? "#fff" : "rgb(220 220 220 / .85)"; ctx.fillText(name, tx, p.y);
    }
    void h; void energy;
  };

  return (
    <Scene
      className="pd-holo" label={`${of.name}: ${moons.length} open items round it${down ? ", and it is not answering" : ""}. They are listed on the board below.`} draw={draw} onPick={open} pitch={0.26} dist={3.2} wide={2.75} tall={1.85} level={0.5} idle={1.1} redraw={`${of.id}|${red}|${hover}|${moons.length}`}
      tip={(id) => { const x = of.work.find((q) => q.id === id); return x ? { title: x.title, detail: `${x.what === "issue" ? "Issue" : "Idea"}, ${x.lane}` } : null; }}
    />
  );
}
