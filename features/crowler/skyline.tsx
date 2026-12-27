"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Scene, type Shot } from "@/components/scene";
import { ink, TAU } from "@/features/reactor/draw";
import { spiral } from "@/lib/space";
import { rupees } from "@/lib/money";

export type Row = [symbol: string, close: number, change: number, traded: number];

const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;
const crore = (n: number) => (n >= 1e7 ? `₹${Math.round(n / 1e7).toLocaleString("en-IN")} crore` : rupees(n));
/** A fifth in a day is as far as most shares are let move. */
const LIMIT = 20;
const TALL = 0.34, WIDE = 2.45, HIGH = 1.12;

/**
 * The whole exchange as a city.
 *
 * One tower for each company. What the most money went through stands in the
 * middle, what hardly traded is at the edge. A rise goes up from the ground and
 * a fall goes down into it, so a bad day is a pit and not a colour.
 */
export function Skyline({ rows, mine, watched, on, open }: { rows: Row[]; mine: ReadonlySet<string>; watched: ReadonlySet<string>; on: string | null; open: (symbol: string) => void }) {
  const [colour, setColour] = useState({ up: "#4cc38a", down: "#e5484d" });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const s = getComputedStyle(document.documentElement); setColour({ up: s.getPropertyValue("--up").trim(), down: s.getPropertyValue("--down").trim() }); }, []);

  const plan = useMemo(() => {
    const at = spiral(rows.length), edge = Math.max(1, ...at.map(([x, z]) => Math.hypot(x, z)));
    return { cell: 1 / edge, by: new Map(rows.map((r) => [r[0], r])), towers: rows.map((r, i) => ({ s: r[0], x: at[i][0] / edge, z: at[i][1] / edge, h: (Math.max(-LIMIT, Math.min(LIMIT, r[2])) / LIMIT) * TALL, up: r[2] >= 0, i })) };
  }, [rows]);

  const chosen = on ? plan.towers.find((t) => t.s === on) : undefined;
  const born = useRef(-1);

  const draw = ({ ctx, at, w, h, t, rgb, spot, hot, still, font }: Shot) => {
    if (born.current < 0) born.current = t;
    // A squarer frame has room above and below, so the towers take it.
    const up = Math.max(1, Math.min(2.3, (h / w) * (WIDE / HIGH) * 0.86)), high = TALL * up;
    const rise = still ? 1 : Math.min(1, (t - born.current) / 1.6), sweep = still ? 9 : ((t * 0.32) % 1.5);

    // The ground, and a sweep going out across it.
    for (const [r, a] of [[1.06, 0.45], [0.7, 0.22], [0.35, 0.22], [Math.min(1.06, sweep), sweep < 1.06 ? 0.35 : 0]] as const) {
      if (!a) continue;
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) { const q = at(Math.cos((i / 64) * TAU) * r, 0, Math.sin((i / 64) * TAU) * r); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
      ctx.strokeStyle = ink(rgb, a); ctx.lineWidth = 1; ctx.stroke();
    }

    const seen = plan.towers.map((m) => {
      // Each one goes up as the wave reaches it.
      const grown = Math.max(0, Math.min(1, rise * 2.2 - Math.hypot(m.x, m.z) * 1.2));
      const foot = at(m.x, 0, m.z), top = at(m.x, m.h * up * grown, m.z);
      return { m, foot, top };
    }).sort((a, b) => b.foot.z - a.foot.z);

    // Far to near in bands, each colour drawn in one stroke: thousands of
    // separate strokes a frame is what makes a phone hot. A needle with a lit
    // tip, not a slab: slabs three thousand deep are a wall.
    const BANDS = 6, per = Math.ceil(seen.length / BANDS);
    ctx.lineCap = "butt";
    for (let k = 0; k < BANDS; k++) {
      const band = seen.slice(k * per, (k + 1) * per), near = (k + 1) / BANDS;
      for (const rose of [false, true]) {
        const stem = new Path2D(), tip = new Path2D();
        let wide = 1;
        for (const { m, foot, top } of band) {
          if (m.up !== rose) continue;
          stem.moveTo(foot.x, foot.y); stem.lineTo(top.x, top.y);
          // Bigger moves carry a longer light.
          const len = Math.min(Math.abs(top.y - foot.y), 2 + Math.abs(m.h) * 26) * Math.sign(foot.y - top.y || 1);
          tip.moveTo(top.x, top.y); tip.lineTo(top.x + (foot.x - top.x) * 0.04, top.y + (len || (rose ? 1 : -1)));
          wide = foot.s;
        }
        ctx.strokeStyle = rose ? colour.up : colour.down;
        ctx.lineWidth = Math.max(0.8, wide * plan.cell * 0.3); ctx.globalAlpha = 0.14 + near * 0.26; ctx.stroke(stem);
        ctx.lineWidth = Math.max(1.4, wide * plan.cell * 0.62); ctx.globalAlpha = 0.45 + near * 0.55; ctx.stroke(tip);
      }
    }
    ctx.globalAlpha = 1;

    ctx.font = `12px ${font}`; ctx.textBaseline = "middle";
    const taken: { x: number; y: number }[] = [];
    for (let k = seen.length - 1; k >= 0; k--) {
      const { m, foot, top } = seen[k];
      const own = mine.has(m.s), eye = watched.has(m.s), pick = m.s === on || m.s === hot;
      if (!own && !eye && !pick && m.i > 11) continue;
      const wide = Math.max(3, foot.s * plan.cell * 0.62), y0 = Math.min(foot.y, top.y), y1 = Math.max(foot.y, top.y);
      if (own || eye || pick) {
        ctx.strokeStyle = ink(rgb, pick ? 1 : 0.8); ctx.lineWidth = pick ? 1.6 : 1;
        ctx.strokeRect(foot.x - wide / 2 - 2, y0 - 2, wide + 4, y1 - y0 + 4);
      }
      if (pick) {
        // A line up out of the crowd, so the one asked about can be found.
        const peak = at(m.x, high * 1.12, m.z);
        ctx.beginPath(); ctx.moveTo(top.x, y0); ctx.lineTo(peak.x, peak.y); ctx.strokeStyle = ink(rgb, 0.7); ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(peak.x, peak.y, 3, 0, TAU); ctx.fillStyle = ink(rgb, 1); ctx.fill();
      }
      const lx = pick ? at(m.x, high * 1.12, m.z).x + 8 : top.x + wide / 2 + 4, ly = pick ? at(m.x, high * 1.12, m.z).y : m.up ? y0 - 5 : y1 + 7;
      if (!pick && (w < 520 || taken.some((q) => Math.abs(q.x - lx) < 74 && Math.abs(q.y - ly) < 14))) continue;
      taken.push({ x: lx, y: ly });
      ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgb(0 0 0 / .9)"; ctx.strokeText(m.s, lx, ly);
      ctx.fillStyle = pick || own ? ink(rgb, 1) : "rgb(220 220 220 / .82)"; ctx.fillText(m.s, lx, ly);
    }
    for (const { m, foot, top } of seen) spot(m.s, foot.x, (foot.y + top.y) / 2, Math.max(2, Math.min(9, foot.s * plan.cell * 0.5)));
  };

  return (
    <div ref={box}>
      <Scene
        className="cw-sky" label={`${rows.length} companies: ${rows.filter((r) => r[2] > 0).length} rose, ${rows.filter((r) => r[2] < 0).length} fell. The list below opens any of them.`}
        draw={draw} onPick={open} pitch={0.3} dist={2.6} wide={WIDE} tall={HIGH} idle={0.5} level={0.55} redraw={`${rows.length}|${on}|${colour.up}`} face={chosen ? { x: chosen.x, z: chosen.z } : null}
        tip={(id) => { const r = plan.by.get(id); return r ? { title: `${r[0]} ${pct(r[2])}`, detail: `${rupees(r[1], 2)}, ${crore(r[3])} traded` } : null; }}
      />
    </div>
  );
}
