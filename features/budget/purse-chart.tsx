"use client";

import { useEffect, useRef, useState } from "react";
import type { Ahead, Month, Point } from "@/core/money";
import { rupees } from "./charts";

const short = (n: number) => { const a = Math.abs(n), s = n < 0 ? "-" : ""; return a >= 1e7 ? `${s}${+(a / 1e7).toFixed(1)}Cr` : a >= 1e5 ? `${s}${+(a / 1e5).toFixed(1)}L` : a >= 1000 ? `${s}${+(a / 1000).toFixed(a < 10_000 ? 1 : 0)}k` : `${s}${Math.round(a)}`; };
export const dayName = (d: string, year = false) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

function useWide<T extends HTMLElement>() {
  const ref = useRef<T>(null), [w, setW] = useState(0);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w] as const;
}
/** Round numbers to rule the page with. */
function rules(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 3 || 1, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step) out.push(v);
  return out;
}

/** What there was, day by day, and where it goes at this rate. Solid is what happened, dashed is a sum. */
export function BurnChart({ past, ahead, height = 236 }: { past: Point[]; ahead: Ahead | null; height?: number }) {
  const [box, w] = useWide<HTMLDivElement>(), [at, setAt] = useState<number | null>(null);
  const next = ahead?.line.slice(1) ?? [], all = [...past, ...next], n = all.length, now = past.length - 1;
  const lo = Math.min(0, ...all.map((p) => p.v)), hi = Math.max(1, ...all.map((p) => p.v)) * 1.06, left = 4, right = 46, foot = 24, top = 24;
  const x = (i: number) => left + (n < 2 ? 0 : (i / (n - 1)) * (w - left - right)), y = (v: number) => height - foot - ((v - lo) / (hi - lo)) * (height - foot - top);
  // A balance holds until something moves it, so it is drawn in steps and not as a slope.
  const steps = past.map((p, i) => (i ? `H${x(i).toFixed(1)}V${y(p.v).toFixed(1)}` : `M${x(0).toFixed(1)} ${y(p.v).toFixed(1)}`)).join("");
  const dash = [past[now], ...next].filter(Boolean).map((p, i) => `${i ? "L" : "M"}${x(now + i).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");
  const hot = at === null ? null : all[at], every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 92))));
  const dry = ahead?.dry && ahead.line.at(-1)?.day === ahead.dry ? n - 1 : null;
  const say = `Balance by day. ${past.length > 1 ? `${rupees(past[0].v)} on ${dayName(past[0].day)}, ${rupees(past[now].v)} now.` : `${rupees(past[now]?.v ?? 0)} now.`}${next.length ? ` At this rate ${rupees(next.at(-1)!.v)} on ${dayName(next.at(-1)!.day)}.` : ""}${ahead?.dry ? ` It runs out on ${dayName(ahead.dry)}.` : ""} Use the arrow keys for each day.`;
  return (
    <div className="mny-plot" ref={box} style={{ height }}>
      {w > 0 && n > 0 && (
        <svg width={w} height={height} tabIndex={0} role="img" aria-label={say}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), px = (e.clientX - r.left) * (w / (r.width || w)); setAt(Math.max(0, Math.min(n - 1, Math.round(((px - left) / (w - left - right)) * (n - 1))))); }}
          onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt((i) => Math.max(0, Math.min(n - 1, (i ?? now) + (e.key === "ArrowLeft" ? -1 : 1)))); } }}>
          <defs><linearGradient id="mny-f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--arc)" stopOpacity=".2" /><stop offset="1" stopColor="var(--arc)" stopOpacity="0" /></linearGradient></defs>
          {rules(lo, hi).map((v) => <g key={v} className={v === 0 ? "mny-r zero" : "mny-r"}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} /><text x={w - right + 8} y={y(v)} dy=".32em">{short(v)}</text></g>)}
          {past.length > 1 && <path d={`${steps}V${y(0)}H${x(0)}Z`} fill="url(#mny-f)" />}
          {past.length > 1 && <path d={steps} className="mny-l" />}
          {next.length > 0 && <path d={dash} className="mny-d" />}
          {past.length > 0 && <g className="mny-now"><line x1={x(now)} x2={x(now)} y1={top - 6} y2={height - foot} /><circle cx={x(now)} cy={y(past[now].v)} r="4.5" />{at === null && <text x={x(now)} y={top - 11} textAnchor={x(now) < 40 ? "start" : x(now) > w - right - 40 ? "end" : "middle"}>Today</text>}</g>}
          {dry !== null && <circle className="mny-dry" cx={x(dry)} cy={y(0)} r="4.5" />}
          {at === null && all.map((p, i) => (n - 1 - i) % every === 0 && Math.abs(x(i) - x(now)) > -1 && <text key={p.day} className="mny-t" x={Math.max(20, Math.min(w - right - 14, x(i)))} y={height - 6} textAnchor="middle">{dayName(p.day)}</text>)}
          {hot && at !== null && <g className="mny-x"><line x1={x(at)} x2={x(at)} y1={top - 6} y2={height - foot} /><circle cx={x(at)} cy={y(hot.v)} r="4.5" /></g>}
        </svg>
      )}
      {hot && at !== null && <><span className="k-pill" style={{ left: Math.max(34, Math.min(w - 44, x(at))) }}>{dayName(hot.day)}</span><span className="k-tip" style={{ left: Math.max(4, x(at) + (x(at) > w * .6 ? -128 : 12)), top: Math.max(0, y(hot.v) - 42) }}>{rupees(hot.v)}{at > now ? " at this rate" : ""}</span></>}
    </div>
  );
}

/** What came in beside what went out, month by month. */
export function InOut({ months, height = 216 }: { months: Month[]; height?: number }) {
  const [box, w] = useWide<HTMLDivElement>(), [at, setAt] = useState<number | null>(null);
  const n = months.length, hi = Math.max(1, ...months.flatMap((m) => [m.in, m.out])) * 1.05, right = 46, foot = 24, top = 10;
  const slot = (w - right) / Math.max(1, n), bar = Math.max(4, Math.min(24, slot * .3)), y = (v: number) => height - foot - (v / hi) * (height - foot - top), mid = (i: number) => slot * (i + .5);
  const hot = at === null ? null : months[at];
  const col = (cx: number, v: number, c: string) => { const h = height - foot - y(v), r = Math.min(4, bar / 2, h); return v > 0 && <path className={c} d={`M${cx} ${height - foot}V${y(v) + r}Q${cx} ${y(v)} ${cx + r} ${y(v)}H${cx + bar - r}Q${cx + bar} ${y(v)} ${cx + bar} ${y(v) + r}V${height - foot}Z`} />; };
  return (
    <div className="mny-plot" ref={box} style={{ height }}>
      {w > 0 && n > 0 && (
        <svg width={w} height={height} tabIndex={0} role="img" aria-label={`Money in and out by month. ${months.map((m) => `${monthName(m.month)}: ${rupees(m.in)} in, ${rupees(m.out)} spent`).join("; ")}`}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) * (w / (r.width || w))) / slot)))); }} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n) + (e.key === "ArrowLeft" ? -1 : 1)))); } }}>
          {rules(0, hi).map((v) => <g key={v} className={v === 0 ? "mny-r zero" : "mny-r"}><line x1="0" x2={w - right} y1={y(v)} y2={y(v)} /><text x={w - right + 8} y={y(v)} dy=".32em">{short(v)}</text></g>)}
          {months.map((m, i) => <g key={m.month} className={at !== null && at !== i ? "mny-faint" : ""}>{col(mid(i) - bar - 1, m.in, "mny-in")}{col(mid(i) + 1, m.out, "mny-out")}<text className="mny-t" x={mid(i)} y={height - 6} textAnchor="middle">{n > 8 && w < 460 && (n - 1 - i) % 2 ? "" : monthName(m.month)}</text></g>)}
        </svg>
      )}
      {hot && at !== null && <span className="k-tip mny-tip" style={{ left: Math.max(4, Math.min(w - 170, mid(at) - 80)), top: 0 }}><b>{monthName(hot.month)}{hot.partial ? " so far" : ""}</b><span><i className="k-in" />{rupees(hot.in)} in</span><span><i className="k-out" />{rupees(hot.out)} spent</span><span>{hot.in >= hot.out ? `${rupees(hot.in - hot.out)} kept` : `${rupees(hot.out - hot.in)} more out than in`}</span></span>}
    </div>
  );
}
