"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { PLATES, plateSrc, type Plate } from "./plates";
import "./kit.css";

/**
 * A photograph with the page's first facts standing on it.
 *
 * The picture moves a little and very slowly, which is enough to make it a
 * place and not a wallpaper. What it is of is written in its corner.
 */
export function Scenery({ plate, children, className = "", tall }: { plate: Plate; children: ReactNode; className?: string; tall?: boolean }) {
  const p = PLATES[plate];
  return (
    <section className={`k-scene${tall ? " tall" : ""} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img key={plate} src={plateSrc(plate)} alt={p.alt} style={{ objectPosition: p.at }} fetchPriority="high" />
      <div className="k-scene-in">{children}</div>
      <small className="k-credit">{p.credit}</small>
    </section>
  );
}

/** A picture from the network, which can fail. What stands in for it says who it was from. */
export function Shot({ src, from, alt = "", className = "" }: { src?: string | null; from: string; alt?: string; className?: string }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return (
    <span className={`k-shot ${className}`}>
      {src && !bad
        // eslint-disable-next-line @next/next/no-img-element -- hosts are whatever the papers use
        ? <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} onLoad={(e) => { if (e.currentTarget.naturalWidth < 40) setBad(true); }} />
        : <b aria-hidden>{from}</b>}
    </span>
  );
}

/** A number at the size of the thing it is about, with its decimals and unit stood back. */
export function Big({ v, unit, sign }: { v: string | number | null; unit?: string; sign?: boolean }) {
  if (v === null) return <span className="k-big none">–</span>;
  const [whole, part] = String(v).split(/(?=\.\d+$)/);
  return <span className="k-big">{sign && Number(v) > 0 ? "+" : ""}{whole}{part && <i>{part}</i>}{unit && <i className="u">{unit}</i>}</span>;
}

export function Stat({ label, v, unit, note, change, href, children }: {
  label: string; v: string | number | null; unit?: string; note?: ReactNode;
  /** A chip against the label: which way, and in what words. */
  change?: { good: boolean; text: string } | null; href?: string; children?: ReactNode;
}) {
  const body = (
    <>
      <span className="k-stat-h">{label}{change && <em className={change.good ? "up" : "dn"}>{change.text}</em>}{href && <ArrowUpRight aria-hidden />}</span>
      <Big v={v} unit={unit} />
      {children}
      {note && <span className="k-note">{note}</span>}
    </>
  );
  return href ? <Link className="k-card k-stat" href={href}>{body}</Link> : <div className="k-card k-stat">{body}</div>;
}

export interface Dot { /** What the date pill says. */ at: string; /** Under the axis, where there is room. */ tick?: string; v: number | null }

/** Joins the points without overshooting them: a curve that dips below a low is a lie. */
function path(pts: [number, number][]): string {
  if (pts.length < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]), m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (dx[i] || 1));
  const t = pts.map((_, i) => (i === 0 ? m[0] : i === pts.length - 1 ? m[i - 1] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i])));
  return pts.reduce((d, [x, y], i) => i ? `${d}C${(pts[i - 1][0] + dx[i - 1] / 3).toFixed(1)} ${(pts[i - 1][1] + (t[i - 1] * dx[i - 1]) / 3).toFixed(1)} ${(x - dx[i - 1] / 3).toFixed(1)} ${(y - (t[i] * dx[i - 1]) / 3).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}`, "");
}

/**
 * One line, or one row of bars, over time.
 *
 * A gap in the record is a gap in the line. The target is dashed. Point at it,
 * or use the arrow keys, for the figure under a white pill with its date.
 */
export function Trend({ dots, target, height = 180, bars = false, label, say = (n) => String(n), low, floor }: {
  dots: Dot[]; target?: { v: number; text: string }; height?: number; bars?: boolean; label: string; say?: (n: number) => string;
  /** True for a value worth a second look. Marked in yellow. */
  low?: (n: number) => boolean; floor?: number;
}) {
  const box = useRef<HTMLDivElement>(null), id = useId().replace(/:/g, "");
  const [w, setW] = useState(0), [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const foot = 24, top = 26, right = 44, n = dots.length;
  const real = dots.map((d) => d.v).filter((v): v is number => v !== null);
  const plot = useMemo(() => {
    const vs = target ? [...real, target.v] : real;
    if (!vs.length || !w) return null;
    let lo = floor ?? (bars ? 0 : Math.min(...vs)), hi = Math.max(...vs);
    if (hi === lo) { hi += 1; lo = bars ? 0 : lo - 1; }
    if (!bars && floor === undefined) lo -= (hi - lo) * 0.12;
    const x = (i: number) => bars ? ((i + 0.5) / n) * (w - right) : n < 2 ? (w - right) / 2 : 6 + (i / (n - 1)) * (w - right - 12);
    const y = (v: number) => height - foot - ((v - lo) / (hi - lo)) * (height - foot - top);
    const runs: [number, number][][] = [[]];
    dots.forEach((d, i) => { if (d.v === null) { if (runs[runs.length - 1].length) runs.push([]); } else runs[runs.length - 1].push([x(i), y(d.v)]); });
    return { x, y, lo, hi, runs: runs.filter((r) => r.length) };
  }, [dots, w, height, bars, target?.v, floor]); // eslint-disable-line react-hooks/exhaustive-deps

  const point = (px: number) => setAt(Math.max(0, Math.min(n - 1, bars ? Math.floor((px / (w - right)) * n) : Math.round(((px - 6) / (w - right - 12)) * (n - 1)))));
  const hot = at === null ? null : dots[at], every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 74))));
  const spell = `${label}. ${dots.filter((d) => d.v !== null).map((d) => `${d.at}: ${say(d.v!)}`).join("; ")}`;

  return (
    <div className="k-trend" ref={box} style={{ height }}>
      {plot && (
        <svg
          width={w} height={height} tabIndex={0} role="img" aria-label={spell}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); /* Bigger text draws the chart larger than it measures itself. */ point((e.clientX - r.left) * (w / (r.width || w))); }} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n) + (e.key === "ArrowLeft" ? -1 : 1)))); } }}
        >
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".2" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          {[0, 0.5, 1].map((f) => { const v = plot.lo + (plot.hi - plot.lo) * f; return <g key={f} className="k-rule"><line x1="0" x2={w - right} y1={plot.y(v)} y2={plot.y(v)} /><text x={w - right + 8} y={plot.y(v)} dy=".32em">{say(v)}</text></g>; })}
          {dots.map((d, i) => d.tick !== undefined && i % every === (n - 1) % every && at === null && <text key={i} className="k-tick" x={Math.min(w - right - 12, Math.max(12, plot.x(i)))} y={height - 5} textAnchor="middle">{d.tick}</text>)}
          <g className={bars ? "k-bars" : "k-line"}>
            {bars
              ? dots.map((d, i) => { const bw = Math.max(2, Math.min(22, ((w - right) / n) * 0.62)); const h = d.v === null ? 2 : Math.max(2, height - foot - plot.y(d.v)); return <rect key={i} x={plot.x(i) - bw / 2} y={height - foot - h} width={bw} height={h} rx={Math.min(4, bw / 2)} className={d.v === null ? "none" : at === i ? "hot" : target && d.v >= target.v ? "met" : ""} style={{ "--i": i } as CSSProperties} />; })
              : plot.runs.map((r, i) => r.length === 1 ? <circle key={i} cx={r[0][0]} cy={r[0][1]} r="3" fill="currentColor" /> : <g key={i}><path d={`${path(r)}L${r[r.length - 1][0]} ${height - foot}L${r[0][0]} ${height - foot}Z`} fill={`url(#${id})`} /><path d={path(r)} className="l" pathLength={1} /></g>)}
          </g>
          {low && dots.map((d, i) => d.v !== null && low(d.v) && !bars && <circle key={i} className="k-low" cx={plot.x(i)} cy={plot.y(d.v)} r="3.5" />)}
          {target && <g className="k-target"><line x1="0" x2={w - right} y1={plot.y(target.v)} y2={plot.y(target.v)} /><text x="0" y={plot.y(target.v) - 7}>{target.text}</text></g>}
          {hot && at !== null && !bars && <g className="k-cross"><line x1={plot.x(at)} x2={plot.x(at)} y1={top - 6} y2={height - foot} />{hot.v !== null && <circle cx={plot.x(at)} cy={plot.y(hot.v)} r="4.5" />}</g>}
        </svg>
      )}
      {hot && plot && at !== null && (
        <>
          <span className="k-pill" style={{ left: Math.max(34, Math.min(w - 44, plot.x(at))) }}>{hot.at}</span>
          <span className="k-tip" style={{ left: Math.max(4, Math.min(w - 96, plot.x(at) + (plot.x(at) > w * 0.6 ? -100 : 12))), top: Math.max(0, (hot.v === null ? height / 2 : plot.y(hot.v)) - 40) }}>{hot.v === null ? "nothing in" : say(hot.v)}</span>
        </>
      )}
      {!real.length && w > 0 && <p className="k-none"><span>Nothing in yet</span></p>}
    </div>
  );
}

export interface Node { id: string; /** 0 to 1 along the axis. */ x: number; icon: ReactNode; title: string; sub: string; on?: boolean; href?: string; onOpen?: () => void }

/**
 * Things that happened, on a line, joined in the order they came.
 *
 * Two that would sit on each other go on separate rows, and the thread between
 * them is what keeps the order readable once they do.
 */
/** Side to side when there is room between them, top to bottom when they overlap. */
function join(a: { x: number; lane: number }, b: { x: number; lane: number }, wide: number, high: number, y: (lane: number) => number): string {
  const x1 = a.x + wide, x2 = b.x;
  if (x2 - x1 >= 20 || a.lane === b.lane) { const y1 = y(a.lane) + high / 2, y2 = y(b.lane) + high / 2, s = Math.max(10, (x2 - x1) / 2); return `M${x1} ${y1}C${x1 + s} ${y1} ${x2 - s} ${y2} ${x2} ${y2}`; }
  // Leave from a point the two share, so the line never runs under either of them.
  const down = b.lane > a.lane, y1 = y(a.lane) + (down ? high : 0), y2 = y(b.lane) + (down ? 0 : high), from = Math.min(x1 - 24, Math.max(a.x + 22, x2 + 22)), to = x2 + 22, m = (y1 + y2) / 2;
  return `M${from} ${y1}C${from} ${m} ${to} ${m} ${to} ${y2}`;
}

export function Timeline({ nodes, ticks, label, wide = 176, least = 760, follow = 1 }: { nodes: Node[]; ticks: { x: number; text: string }[]; label: string; wide?: number; /** Narrower than this and it scrolls. */ least?: number; /** The part to keep in sight, 0 to 1. */ follow?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const w = Math.max(room, least);
  useEffect(() => { const el = box.current; if (el && room) el.scrollTo({ left: follow * w - room / 2 }); }, [follow, room, w]);
  const high = 44, row = 62;
  const ends: number[] = [];
  const put = [...nodes].sort((a, b) => a.x - b.x).map((n) => {
    const x = Math.max(0, Math.min(w - wide, n.x * w - wide / 2));
    let lane = ends.findIndex((e) => e + 14 <= x);
    if (lane < 0) { if (ends.length < 4) lane = ends.length; else lane = ends.indexOf(Math.min(...ends)); }
    ends[lane] = x + wide;
    return { n, x, lane };
  });
  const lanes = Math.max(1, ends.length), h = lanes * row + (ticks.length ? 40 : 0), y = (lane: number) => 8 + lane * row;
  return (
    <div className="k-time" ref={box} role="group" aria-label={label} tabIndex={0}>
      {room > 0 && (
        <div style={{ width: w, height: h }}>
          <svg width={w} height={h} aria-hidden>
            {ticks.map((t) => <g key={`${t.x}-${t.text}`}><line x1={t.x * w} x2={t.x * w} y1="0" y2={h - 24} /><text x={t.x * w} y={h - 6} textAnchor={t.x > 0.96 ? "end" : t.x < 0.04 ? "start" : "middle"}>{t.text}</text></g>)}
            {put.slice(1).map((b, i) => { return <path key={b.n.id} d={join(put[i], b, wide, high, y)} pathLength={1} style={{ "--i": i } as CSSProperties} />; })}
          </svg>
          {put.map(({ n, x, lane }, i) => {
            const style = { left: x, top: y(lane), width: wide, height: high, "--i": i } as CSSProperties, cls = `k-node${n.on ? " on" : ""}`;
            const body = <><i aria-hidden>{n.icon}</i><span><b>{n.title}</b><small>{n.sub}</small></span></>;
            return n.href ? <Link key={n.id} href={n.href} className={cls} style={style}>{body}</Link>
              : n.onOpen ? <button key={n.id} onClick={n.onOpen} className={cls} style={style} aria-pressed={n.on}>{body}</button>
              : <div key={n.id} className={cls} style={style}>{body}</div>;
          })}
        </div>
      )}
    </div>
  );
}

/** How much of it is done. The number beside it says the same. */
export function Bar({ of }: { of: number | null }) {
  return <span className="k-bar" aria-hidden><i style={{ width: `${Math.max(0, Math.min(1, of ?? 0)) * 100}%` }} /></span>;
}
