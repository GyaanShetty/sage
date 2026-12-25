"use client";

/** The instruments under the picture: the same points, counted five ways. */

import { useMemo } from "react";
import Link from "next/link";
import { balance, KIND_NAME } from "@/core/home/ontology";
import type { Home, Ontology } from "@/core/home/read";
import { tzDay } from "@/lib/config";
import { ago, Gauge } from "./bits";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Flow({ data }: { data: Ontology }) {
  const { added, done, max } = useMemo(() => {
    const n = 21, today = Date.parse(`${tzDay()}T00:00:00Z`);
    const added = new Array<number>(n).fill(0), done = new Array<number>(n).fill(0);
    for (const p of data.points) {
      if (p.kind !== "task") continue;
      const i = n - 1 - Math.round((today - Date.parse(`${tzDay(new Date(p.at))}T00:00:00Z`)) / 86_400_000);
      if (i >= 0 && i < n) (p.id.startsWith("t:") ? added : done)[i]++;
    }
    return { added, done, max: Math.max(1, ...added, ...done) };
  }, [data]);
  // Stepped, because a day is a bucket and a curve between two days is a fiction.
  const path = (v: number[]) => v.map((y, i) => `${i ? "L" : "M"}${(i / v.length) * 100},${38 - (y / max) * 34}H${((i + 1) / v.length) * 100}`).join("");
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  return (
    <>
      <svg className="fl-w" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={`${sum(added)} tasks added and ${sum(done)} finished in three weeks`}>
        <path className="a" d={`${path(added)}V40H0Z`} /><path className="al" d={path(added)} />
        <path className="d" d={`${path(done)}V40H0Z`} /><path className="dl" d={path(done)} />
      </svg>
      <p className="ins-key"><i className="steel" />{sum(added)} added<i className="wine" />{sum(done)} finished</p>
    </>
  );
}

function Radar({ data }: { data: Ontology }) {
  const rows = useMemo(() => balance(data.points).slice(0, 8), [data]);
  if (rows.length < 3) return <p className="ins-none">Needs a few weeks of three or more kinds of thing.</p>;
  const at = (i: number, r: number) => { const a = (i / rows.length) * Math.PI * 2 - Math.PI / 2; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]; };
  // One week against his usual. Twice as much as usual reaches the rim.
  const part = (r: (typeof rows)[number]) => Math.min(1, r.week / Math.max(r.usual * 2, 1));
  const ring = (f: (r: (typeof rows)[number], i: number) => number) => rows.map((r, i) => at(i, f(r, i)).map((n) => n.toFixed(1)).join(",")).join(" ");
  return (
    <svg className="rd" viewBox="-24 -4 148 108" role="img" aria-label={rows.map((r) => `${KIND_NAME[r.kind]}: ${r.week} this week, usually ${r.usual.toFixed(1)}`).join(". ")}>
      {[38, 25.3, 12.6].map((r) => <polygon key={r} className="g" points={ring(() => r)} />)}
      <polygon className="u" points={ring(() => 19)} /><polygon className="w" points={ring((r) => 3 + part(r) * 35)} />
      {rows.map((r, i) => { const [x, y] = at(i, 45); return <text key={r.kind} x={x} y={y + 2} textAnchor={x < 45 ? "end" : x > 55 ? "start" : "middle"}>{KIND_NAME[r.kind]}</text>; })}
    </svg>
  );
}

function Hours({ data }: { data: Ontology }) {
  // The top tenth sets the scale, so one freak hour does not grey out the rest.
  const sorted = data.hours.flat().filter(Boolean).sort((a, b) => a - b);
  const max = Math.max(1, sorted[Math.floor(sorted.length * 0.95)] ?? 1);
  return (
    <div className="hh" role="img" aria-label="Activity by weekday and hour">
      {data.hours.map((row, d) => (
        <div key={d}><span>{DAYS[d]}</span>{row.map((n, h) => <i key={h} title={`${DAYS[d]} ${h}:00, ${n}`} style={{ opacity: n ? 0.14 + 0.86 * Math.min(1, n / max) : undefined }} className={n ? "on" : ""} />)}</div>
      ))}
      <p><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></p>
    </div>
  );
}

export function Strip({ home, data }: { home: Home | null; data: Ontology | null }) {
  const done = home?.doneToday.length ?? 0;
  const owed = (home?.day.dueToday ?? 0) + (home?.day.overdue ?? 0);
  const all = done + owed;
  return (
    <section className="ins" aria-label="Instruments">
      <div className="ins-c log">
        <h3>Latest</h3>
        <ul>{(data?.points ?? []).slice(0, 5).map((p) => <li key={p.id}><Link href={p.href}><span>{p.label}</span><time>{ago(p.at)}</time></Link></li>)}</ul>
        {data && !data.points.length && <p className="ins-none">Nothing has happened yet.</p>}
      </div>
      <div className="ins-c"><h3>Tasks, three weeks</h3>{data && <Flow data={data} />}</div>
      <div className="ins-c"><h3>This week against usual</h3>{data && <Radar data={data} />}</div>
      <div className="ins-c"><h3>Hours</h3>{data && <Hours data={data} />}</div>
      <div className="ins-c day">
        <h3>Today</h3>
        <Gauge part={all ? done / all : 0} label={`${done} of ${all} finished today`}><b>{done}</b><span>{all ? `of ${all} done` : "finished"}</span></Gauge>
      </div>
    </section>
  );
}
