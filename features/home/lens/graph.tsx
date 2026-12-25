"use client";

/**
 * Everything SAGE holds, drawn from the middle outwards in time.
 *
 * Direction is what kind of thing it is, distance is how long ago. Nothing
 * moves around to look busy: the cloud turns slowly as one object, and points
 * only light up because the pointer is near them or because they are recent.
 */

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { arrange, KIND_NAME, radiusFor, RINGS, type Point } from "@/core/home/ontology";
import type { Ontology } from "@/core/home/read";
import { ago } from "../bits";
import { clamp, ease, useCanvas } from "../use-canvas";

export function GraphLens({ data, find }: { data: Ontology; find: string }) {
  const router = useRouter();
  const { points, edges } = data;
  const { spots, sectors } = useMemo(() => arrange(points), [points]);
  const near = useMemo(() => {
    const m = new Map<number, number[]>();
    for (const [a, b] of edges) { m.set(a, [...(m.get(a) ?? []), b]); m.set(b, [...(m.get(b) ?? []), a]); }
    return m;
  }, [edges]);
  const q = find.trim().toLowerCase();
  const hits = useMemo(() => (q.length < 2 ? null : new Set(points.flatMap((p, i) => (p.label.toLowerCase().includes(q) ? [i] : [])))), [points, q]);
  const [hover, setHover] = useState<number | null>(null);
  const held = useRef<number | null>(null);
  const drawn = useRef<{ x: number; y: number }[]>([]);

  const ref = useCanvas(({ g, w, h, t, at, ink, still }) => {
    const narrow = w < 720;
    const cx = narrow ? w / 2 : w * 0.63, cy = narrow ? h * 0.55 : h * 0.5;
    // Wider than tall, like looking across it rather than down on it.
    const ry = Math.min(h * (narrow ? 0.4 : 0.47), w * 0.42), rx = Math.min(narrow ? w * 0.47 : ry * 1.38, w * 0.315);
    const grow = ease(t / 1.6);
    const turn = still ? 0 : t * 0.006;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const px = (x: number, y: number, k = 1) => ({ x: cx + (x * cos - y * sin) * rx * k, y: cy + (x * sin + y * cos) * ry * k });
    const family = getComputedStyle(g.canvas).fontFamily;
    const steel = ink("steel"), pale = ink("ink"), amber = ink("amber"), dim = ink("ink-3"), ground = ink("ground");

    // Rings of time.
    g.lineWidth = 1; g.strokeStyle = pale;
    for (const ring of RINGS) {
      const r = radiusFor(ring.days) * grow;
      g.globalAlpha = 0.1; g.beginPath(); g.ellipse(cx, cy, rx * r, ry * r, 0, 0, Math.PI * 2); g.stroke();
    }

    const now = Date.now();
    const pos = spots.map((s, i) => px(s.x, s.y, ease((t - (i % 40) * 0.012) / 1.5)));
    drawn.current = pos;

    // The nearest point to the pointer, if it is near enough to mean it.
    let best = -1, bestD = 26 * 26;
    if (at) pos.forEach((p, i) => { const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2; if (d < bestD) { bestD = d; best = i; } });
    const focus = best >= 0 ? best : null;
    if (focus !== held.current) { held.current = focus; queueMicrotask(() => setHover(focus)); }
    const lit = focus === null ? null : new Set([focus, ...(near.get(focus) ?? [])]);

    g.strokeStyle = steel; g.lineWidth = 0.7;
    g.globalAlpha = (lit || hits ? 0.07 : 0.17) * grow;
    // Bent towards the middle, so lines between the same two kinds run
    // together as a strand instead of crossing the picture as hair.
    const link = (a: number, b: number) => {
      const mx = (pos[a].x + pos[b].x) / 2, my = (pos[a].y + pos[b].y) / 2;
      const far = Math.min(1, Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y) / rx);
      g.moveTo(pos[a].x, pos[a].y);
      g.quadraticCurveTo(mx + (cx - mx) * 0.85 * far, my + (cy - my) * 0.85 * far, pos[b].x, pos[b].y);
    };
    g.beginPath();
    for (const [a, b] of edges) link(a, b);
    g.stroke();
    if (focus !== null) {
      g.globalAlpha = 0.9; g.lineWidth = 1; g.beginPath();
      for (const b of near.get(focus) ?? []) link(focus, b);
      g.moveTo(cx, cy); g.lineTo(pos[focus].x, pos[focus].y);
      g.stroke();
    }

    points.forEach((p, i) => {
      const days = (now - Date.parse(p.at)) / 86_400_000;
      const fresh = clamp(1 - days / 7);
      const on = hits ? hits.has(i) : lit ? lit.has(i) : true;
      const far = clamp(1.15 - Math.log1p(days) / 9, 0.55);
      g.globalAlpha = (on ? (hits || lit ? 1 : far) : 0.1) * grow;
      g.fillStyle = days < 1 ? amber : fresh > 0 || (on && (hits || lit)) ? pale : steel;
      const s = days < 1 ? 4 : fresh > 0 ? 3.2 : 2.4;
      g.fillRect(pos[i].x - s / 2, pos[i].y - s / 2, s, s);
    });

    // The rings are named over the points, on a patch of ground, so the name wins.
    g.font = "500 11px " + family; g.textAlign = "center"; g.textBaseline = "middle";
    for (const ring of RINGS) {
      // The outermost is the edge itself, and the edge has the kinds' names on it.
      if (ring.days >= 365 || (narrow && ring.days !== 30)) continue;
      const y = cy + ry * radiusFor(ring.days) * grow, wide = g.measureText(ring.label).width + 12;
      g.globalAlpha = 0.85; g.fillStyle = ground; g.fillRect(cx - wide / 2, y - 8, wide, 16);
      g.globalAlpha = 0.95; g.fillStyle = dim; g.fillText(ring.label, cx, y);
    }
    g.textBaseline = "alphabetic";

    // The middle: now. A small wire globe, so there is something to orbit.
    const r = radiusFor(0) * ry * 0.5 * grow;
    g.globalAlpha = 1; g.fillStyle = ground; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.strokeStyle = steel; g.lineWidth = 1; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    g.globalAlpha = 0.4;
    for (let k = 1; k < 6; k++) {
      g.beginPath(); g.ellipse(cx, cy, Math.abs(r * Math.cos((k / 6) * Math.PI + (still ? 0 : (t * 0.25) % (Math.PI / 6)))), r, 0, 0, 7); g.stroke();
      const yy = r * Math.cos((k / 6) * Math.PI);
      g.beginPath(); g.moveTo(cx - r * Math.sin((k / 6) * Math.PI), cy + yy); g.lineTo(cx + r * Math.sin((k / 6) * Math.PI), cy + yy); g.stroke();
    }

    // What each direction means.
    g.textBaseline = "middle";
    for (const s of sectors) {
      const mid = (s.from + s.to) / 2;
      const p = px(Math.cos(mid) * 1.1, Math.sin(mid) * 1.1, grow);
      g.textAlign = p.x < cx - 30 ? "right" : p.x > cx + 30 ? "left" : "center";
      // The headline has the top left. A name that would run into it stops short.
      const wall = !narrow && p.y < h * 0.62 ? Math.min(500, w * 0.34 + 40) + 100 : 90;
      const x = g.textAlign === "right" ? Math.max(p.x, wall) : clamp(p.x, 8, w - (g.textAlign === "left" ? 96 : 40)), y = clamp(p.y, 14, h - 14);
      const name = KIND_NAME[s.kind], gap = 6;
      g.font = "400 12px " + family; const tail = g.measureText(String(s.count)).width + gap;
      g.font = "600 12px " + family; const wide = g.measureText(name).width;
      const left = g.textAlign === "right" ? x - wide - tail : g.textAlign === "left" ? x : x - wide / 2;
      g.globalAlpha = 0.78 * grow; g.fillStyle = ground; g.fillRect(left - 5, y - 9, wide + tail + 10, 18);
      g.globalAlpha = 0.92 * grow; g.fillStyle = pale; g.fillText(name, x, y);
      g.font = "400 12px " + family; g.fillStyle = dim;
      if (g.textAlign === "right") { g.fillText(String(s.count), x - wide - gap, y); }
      else if (g.textAlign === "left") { g.fillText(String(s.count), x + wide + gap, y); }
      else { g.textAlign = "left"; g.fillText(String(s.count), x + wide / 2 + gap, y); }
    }
    g.textBaseline = "alphabetic";
  });

  const p: Point | null = hover === null ? null : points[hover] ?? null;
  const spot = hover === null ? null : drawn.current[hover];
  const links = hover === null ? 0 : near.get(hover)?.length ?? 0;
  return (
    <>
      <canvas
        ref={ref} className={`hl-canvas${p ? " on" : ""}`} role="img"
        aria-label={`${points.length} things SAGE holds: ${sectors.map((s) => `${s.count} ${KIND_NAME[s.kind].toLowerCase()}`).join(", ")}.`}
        onClick={() => { if (p) router.push(p.href); }}
      />
      {p && spot && (
        <div className="hl-tip" style={{ left: spot.x, top: spot.y }} data-flip={spot.x > (ref.current?.clientWidth ?? 0) - 280 || undefined}>
          <b>{p.label}</b>
          <span>{KIND_NAME[p.kind]}, {ago(p.at)}{links ? ` · ${links} link${links === 1 ? "" : "s"}` : ""}</span>
        </div>
      )}
      {!points.length && <p className="hl-none">Nothing saved yet. Every task, note, memory and expense becomes a point here.</p>}
      {hits && <p className="hl-found" role="status">{hits.size ? `${hits.size} match${hits.size === 1 ? "" : "es"}` : `Nothing here mentions “${find.trim()}”`}</p>}
    </>
  );
}
