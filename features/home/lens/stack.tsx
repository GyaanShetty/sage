"use client";

/**
 * SAGE, taken apart.
 *
 * Five planes, and what is on each is what is really there: a block per
 * reading on the board, a block per scheduled job, a dot per few things
 * remembered, a drum per connection, and the clock underneath them all,
 * because when that stops everything above it does. Red is broken, dark is
 * switched off.
 *
 * The drawing is ordinary SVG in a skewed coordinate system, so every block is
 * an element with a name and not a pixel.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { KIND_NAME, KINDS, hash01 } from "@/core/home/ontology";
import type { Ontology } from "@/core/home/read";
import type { Pulse } from "@/core/ops/pulse-read";
import { ago } from "../bits";
import { useFeed } from "@/lib/feed";

interface Line { key: string; label: string; value: string; detail?: string; level: "ok" | "watch" | "alert"; href: string }
type Tone = "ok" | "bad" | "warn" | "off";

const SIDE = 200;
/** Plane coordinates to screen: x runs down-right, y runs down-left. */
const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * 0.866, (x + y) * 0.5 - z];
const poly = (pts: [number, number][]) => pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");

function Block({ x, y, s, d, z, tone, name }: { x: number; y: number; s: number; d?: number; z: number; tone: Tone; name: string }) {
  const e = d ?? s;
  return (
    <g className={`st-b ${tone}`}>
      <title>{name}</title>
      <polygon className="l" points={poly([iso(x, y + e, z), iso(x + s, y + e, z), iso(x + s, y + e), iso(x, y + e)])} />
      <polygon className="r" points={poly([iso(x + s, y, z), iso(x + s, y + e, z), iso(x + s, y + e), iso(x + s, y)])} />
      <polygon className="t" points={poly([iso(x, y, z), iso(x + s, y, z), iso(x + s, y + e, z), iso(x, y + e, z)])} />
    </g>
  );
}

function Drum({ x, y, z, tone, name }: { x: number; y: number; z: number; tone: Tone; name: string }) {
  const [cx, cy] = iso(x, y); const r = 15;
  return (
    <g className={`st-b ${tone}`}>
      <title>{name}</title>
      <path className="l" d={`M${cx - r} ${cy - z}v${z}a${r} ${r * 0.55} 0 0 0 ${2 * r} 0v${-z}`} />
      <ellipse className="t" cx={cx} cy={cy - z} rx={r} ry={r * 0.55} />
    </g>
  );
}

const PLATE = poly([iso(0, 0), iso(SIDE, 0), iso(SIDE, SIDE), iso(0, SIDE)]);
/** Front corner first: the plane above hides the back of this one. */
const DRUMS = [[164, 164], [164, 112], [112, 164], [164, 60], [60, 164], [164, 24], [24, 164], [112, 112]] as const;
const CONNECTED = ["google", "outlook", "ticktick", "spotify"];

export function StackLens({ data, pulse }: { data: Ontology; pulse: Pulse | null }) {
  const live = useFeed<{ sitrep: { lines: Line[] } }>("/api/sitrep/live", { everyMs: 60_000 });
  const board = useMemo(() => (live.data?.sitrep.lines ?? []).slice(0, 9), [live.data]);
  const [open, setOpen] = useState<number | null>(null);
  const jobs = pulse?.jobs ?? [];
  const find = (k: string) => pulse?.lines.find((l) => l.key === k);
  const joined = CONNECTED.map((k) => pulse?.lines.find((l) => l.key === k)).filter((l) => !!l);
  const others = pulse?.lines.filter((l) => ["ai", "push", "backup"].includes(l.key)) ?? [];
  const wires = [...joined, ...others];
  const tone = (s: string): Tone => (s === "down" || s === "failed" || s === "alert" ? "bad" : s === "watch" || s === "late" ? "warn" : s === "off" || s === "never" ? "off" : "ok");
  const clock = find("clock");
  const counts = useMemo(() => KINDS.map((k) => ({ k, n: data.points.filter((p) => p.kind === k).length })).filter((c) => c.n), [data.points]);
  // One dot per point until that stops being countable by eye.
  const dots = useMemo(() => data.points.slice(0, 320).map((p) => [10 + hash01(p.id) * 180, 10 + hash01(`${p.id}y`) * 180, p.kind] as const), [data.points]);

  const planes = [
    {
      name: "What you see", href: "/sitrep",
      say: board.length ? `${board.filter((l) => l.level !== "ok").length || "Nothing"} of ${board.length} readings need${board.filter((l) => l.level !== "ok").length === 1 ? "s" : ""} a look` : "Reading the board",
      list: board.filter((l) => l.level !== "ok").map((l) => `${l.label}: ${l.detail || l.value}`),
      art: board.map((l, i) => <Block key={l.key} x={16 + (i % 3) * 60} y={16 + Math.floor(i / 3) * 60} s={48} z={l.level === "ok" ? 5 : 15} tone={tone(l.level)} name={`${l.label}: ${l.value}`} />),
    },
    {
      name: "Jobs", href: "/pulse",
      say: jobs.length ? `${jobs.filter((j) => j.state === "ok" || j.state === "skipped" || j.state === "running").length} of ${jobs.length} on time` : "Checking the schedule",
      list: jobs.filter((j) => ["failed", "late"].includes(j.state)).map((j) => `${j.label}: ${j.state === "late" ? "overdue" : "failed"}`),
      art: jobs.map((j, i) => <Block key={j.name} x={9 + (i % 6) * 31} y={10 + Math.floor(i / 6) * 46} s={23} d={36} z={j.state === "running" ? 18 : j.state === "never" ? 2 : 9} tone={tone(j.state)} name={`${j.label}: ${j.state}`} />),
    },
    {
      name: "What it knows", href: "/memory",
      say: data.points.length ? `${data.points.length.toLocaleString("en-IN")} things` : "Nothing saved yet",
      list: counts.map((c) => `${KIND_NAME[c.k]}: ${c.n.toLocaleString("en-IN")}`),
      art: dots.map(([x, y, k], i) => { const [px, py] = iso(x, y); return <rect key={i} className={`st-d k-${k}`} x={px} y={py - 1} width="2.4" height="2.4" />; }),
    },
    {
      name: "Connections", href: "/settings",
      say: wires.length ? `${wires.filter((l) => l.state === "ok").length} of ${wires.length} working` : "Checking the sign-ins",
      list: wires.filter((l) => l.state === "down" || l.state === "watch").map((l) => `${l.label}: ${l.value}`),
      art: wires.map((l, i) => <Drum key={l.key} x={DRUMS[i % DRUMS.length][0]} y={DRUMS[i % DRUMS.length][1]} z={l.state === "off" ? 5 : 20} tone={tone(l.state)} name={`${l.label}: ${l.value}`} />),
    },
    {
      name: "The clock", href: "/pulse#clock",
      say: clock ? clock.value : "Listening for a beat",
      list: clock ? [clock.detail] : [],
      art: Array.from({ length: 19 }, (_, i) => {
        const k = (i + 1) * 10; const [a, b] = iso(k, 0), [c, d] = iso(k, SIDE), [e, f] = iso(0, k), [p, q] = iso(SIDE, k);
        return <path key={i} className={`st-g ${clock ? tone(clock.state) : "off"}`} d={`M${a} ${b}L${c} ${d}M${e} ${f}L${p} ${q}`} />;
      }),
    },
  ];
  const gap = 112;

  return (
    <div className="st" onPointerLeave={() => setOpen(null)}>
      <svg viewBox={`-272 -30 490 ${gap * 4 + 260}`} preserveAspectRatio="xMaxYMid meet" className="st-svg" role="group" aria-label="SAGE in five layers">
        <defs><marker id="st-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 9 5 1 9" className="st-tip" /></marker></defs>
        <path className="st-arc" markerEnd="url(#st-a)" d={`M-110 ${40} C-290 ${70} -290 ${gap * 3 + 60} -178 ${gap * 3 + 98}`} />
        <path className="st-arc two" markerEnd="url(#st-a)" d={`M-96 ${gap + 24} C-232 ${gap + 50} -240 ${gap * 4 + 40} -176 ${gap * 4 + 92}`} />
        {[...planes.keys()].reverse().map((i) => (
          <g key={i} className={`st-plane${open === i ? " on" : open !== null ? " dim" : ""}`} style={{ ["--y" as string]: `${i * gap}px`, ["--i" as string]: i }} onPointerEnter={() => setOpen(i)}>
            <polygon className="st-plate" points={PLATE} />
            {planes[i].art}
          </g>
        ))}
        {planes.map((p, i) => (
          <path key={p.name} className="st-lead" d={`M180 ${i * gap + 100}H212M212 ${i * gap + 62}V${i * gap + 138}`} />
        ))}
      </svg>
      <ol className="st-list">
        {planes.map((p, i) => (
          <li key={p.name} className={open === i ? "on" : ""} onPointerEnter={() => setOpen(i)}>
            <Link href={p.href} onFocus={() => setOpen(i)} onBlur={() => setOpen(null)}>
              <b>{p.name}</b><span>{p.say}</span>
              {p.list.slice(0, 2).map((s) => <i key={s}>{s}</i>)}
            </Link>
          </li>
        ))}
      </ol>
      {pulse && <p className="st-at">Read {ago(pulse.at)}</p>}
    </div>
  );
}
