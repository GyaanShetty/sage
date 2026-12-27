"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Scene, type Shot } from "@/components/scene";
import { block } from "@/components/solid";
import { sayDays, type Group } from "@/core/assets";
import { ink, TAU } from "@/features/reactor/draw";
import { rupees } from "@/lib/money";
import { spiral } from "@/lib/space";

export interface Stood { id: string; name: string; group: Group; now: number; days: number | null; what: string | null }

const hex = (h: string) => { const n = parseInt(h.trim().slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}`; };

/**
 * What you own, standing on the ground, and what you owe, hanging under it.
 *
 * Height goes by the square root of the money, or a house would flatten
 * everything else to a line. A light on top means a date is close.
 */
export function Vault({ of, on, look, open }: { of: Stood[]; on: string | null; look: Group | null; open: (id: string) => void }) {
  const [red, setRed] = useState("229 72 77");
  useEffect(() => { const v = getComputedStyle(document.documentElement).getPropertyValue("--down"); if (v.trim().startsWith("#")) setRed(hex(v)); }, []);
  const plan = useMemo(() => {
    const seen = of.filter((x) => Math.abs(x.now) >= 1).sort((a, b) => Math.abs(b.now) - Math.abs(a.now)).slice(0, 60);
    const at = spiral(seen.length), edge = Math.max(1, ...at.map(([x, z]) => Math.hypot(x, z))) + 0.6, top = Math.sqrt(Math.max(1, ...seen.map((x) => Math.abs(x.now))));
    return { cell: 1 / edge, towers: seen.map((x, i) => ({ ...x, x: at[i][0] / edge, z: at[i][1] / edge, h: Math.sign(x.now) * Math.max(0.03, (Math.sqrt(Math.abs(x.now)) / top) * 0.92) })) };
  }, [of]);
  const chosen = plan.towers.find((x) => x.id === on), born = useRef(-1);

  const draw = ({ ctx, at, w, t, rgb, spot, hot, still, font }: Shot) => {
    if (born.current < 0) born.current = t;
    const rise = still ? 1 : Math.min(1, (t - born.current) / 1.3);
    const ring = (r: number, a: number, dash: number[] = []) => {
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) { const q = at(Math.cos((i / 72) * TAU) * r, 0, Math.sin((i / 72) * TAU) * r); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
      ctx.setLineDash(dash); ctx.strokeStyle = ink(rgb, a); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    };
    // The floor: a grid cut to a disc, with a turning gate round it.
    ctx.beginPath();
    for (let k = -5; k <= 5; k++) {
      const q = k / 5, half = Math.sqrt(Math.max(0, 1.1 - q * q));
      for (const [a, b] of [[at(q, 0, -half), at(q, 0, half)], [at(-half, 0, q), at(half, 0, q)]]) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    }
    ctx.strokeStyle = ink(rgb, 0.1); ctx.lineWidth = 1; ctx.stroke();
    ring(1.05, 0.5); ring(1.22, 0.16); ring(still ? 0.6 : (t * 0.28) % 1.05, 0.22);
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU + t * 0.06, big = i % 6 === 0, p = at(Math.cos(a) * 1.12, 0, Math.sin(a) * 1.12), q = at(Math.cos(a) * (big ? 1.2 : 1.15), 0, Math.sin(a) * (big ? 1.2 : 1.15)); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.strokeStyle = ink(rgb, big ? 0.7 : 0.28); ctx.stroke(); }

    ctx.font = `12px ${font}`; ctx.textBaseline = "middle";
    const taken: { x: number; y: number; w: number }[] = [];
    const seen = plan.towers.map((m) => ({ m, z: at(m.x, 0, m.z).z })).sort((a, b) => b.z - a.z);
    for (const { m } of seen) {
      const k = Math.max(0, Math.min(1, rise * 2 - Math.hypot(m.x, m.z))), y = m.h * (1 - (1 - k) ** 3), lit = hot === m.id || on === m.id, dim = look && look !== m.group ? 0.22 : 1;
      block(ctx, at, { x: m.x, z: m.z, half: plan.cell * 0.36, y0: Math.min(0, y), y1: Math.max(0, y) }, { rgb: m.now < 0 ? red : rgb, a: dim, lit, floors: Math.min(14, Math.round(Math.abs(m.h) * 14)) });
      const head = at(m.x, y, m.z), foot = at(m.x, 0, m.z);
      if (m.days !== null && m.days <= 14) {
        const on = still || Math.sin(t * 4 + m.x * 9) > -0.3, up = at(m.x, Math.max(0, y) + 0.09, m.z), over = at(m.x, Math.max(0, y), m.z);
        ctx.beginPath(); ctx.moveTo(over.x, over.y); ctx.lineTo(up.x, up.y); ctx.strokeStyle = `rgb(255 255 255 / ${0.5 * dim})`; ctx.stroke();
        ctx.beginPath(); ctx.arc(up.x, up.y, on ? 3.2 : 2, 0, TAU); ctx.fillStyle = `rgb(255 255 255 / ${on ? dim : 0.35})`; ctx.fill();
      }
      spot(m.id, (head.x + foot.x) / 2, (head.y + foot.y) / 2, Math.max(12, Math.min(34, foot.s * plan.cell * 0.4)));
    }
    // Names after everything, so no tower is drawn through one.
    for (const { m } of [...seen].reverse()) {
      const lit = hot === m.id || on === m.id, i = plan.towers.indexOf(m);
      if (!lit && (w < 460 || i > 13 || (look && look !== m.group))) continue;
      const p = at(m.x, m.h > 0 ? m.h : 0, m.z), text = `${m.name}`, wide = ctx.measureText(text).width, x = p.x - wide / 2, y = p.y - p.s * plan.cell * 0.2 - (m.days !== null && m.days <= 14 ? 26 : 12);
      if (!lit && taken.some((q) => Math.abs(q.y - y) < 15 && x < q.x + q.w + 6 && q.x < x + wide + 6)) continue;
      taken.push({ x, y, w: wide });
      ctx.lineWidth = 3; ctx.strokeStyle = "rgb(8 8 8 / .85)"; ctx.strokeText(text, x, y); ctx.fillStyle = lit ? ink(rgb, 1) : "rgb(220 220 220 / .88)"; ctx.fillText(text, x, y);
    }
  };

  return (
    <Scene
      className="as-vault" label={`${plan.towers.length} things standing by what they are worth. The same things are listed below.`} draw={draw} onPick={open}
      pitch={0.36} dist={3.1} wide={2.6} tall={1.95} level={0.62} idle={0.6} redraw={`${of.length}|${on}|${look}|${red}`} face={chosen ? { x: chosen.x, z: chosen.z } : null}
      tip={(id) => { const x = plan.towers.find((q) => q.id === id); return x ? { title: x.name, detail: `${x.now < 0 ? "owe " : ""}${rupees(Math.abs(x.now))}${x.what && x.days !== null ? `, ${x.what} ${sayDays(x.days)}` : ""}` } : null; }}
    />
  );
}
