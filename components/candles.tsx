"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { average, type Candle } from "@/core/stocks/read";
import { TZ } from "@/lib/config";
import "./candles.css";

/** Up and down are told by fill as well as colour: a rise is hollow, a fall is solid. */

interface Props {
  candles: Candle[];
  /** Lengths of the averages to draw, up to three. */
  means?: number[];
  /** Where the averages come from when the chart shows only the end of a longer history. */
  whole?: Candle[];
  volume?: boolean;
  height?: number;
  /** Room left on the right for candles that haven't been shown. */
  ahead?: number;
  /** Draw a line across at this price. */
  mark?: { at: number; text: string };
  /** Plain numbers rather than rupees and dates, for a chart that is a puzzle. */
  blank?: boolean;
  label: string;
}

const money = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: n < 1000 ? 2 : 0 });
const day = (t: number, year = true) => new Date(t).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short", ...(year ? { year: "2-digit" } : {}) });
const big = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)} crore` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} lakh` : Math.round(n).toLocaleString("en-IN"));

export function Candles({ candles, means = [], whole, volume = false, height = 280, ahead = 0, mark, blank = false, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const lines = useMemo(() => {
    const from = whole ?? candles;
    return means.map((n) => ({ n, v: average(from, n).slice(-candles.length) }));
  }, [candles, whole, means.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ro = new ResizeObserver(() => setW(cv.clientWidth));
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx || !w || candles.length < 2) return;
    const css = getComputedStyle(cv), v = (n: string) => css.getPropertyValue(n).trim();
    const up = v("--up"), down = v("--down"), ink = v("--ink"), muted = v("--muted"), rule = v("--line"), hue = v("--arc");
    const dpr = Math.min(2, window.devicePixelRatio || 1), n = candles.length + ahead;
    cv.width = Math.round(w * dpr); cv.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, height);
    ctx.font = `11px ${css.fontFamily}`; ctx.textBaseline = "middle";

    const right = 58, foot = blank ? 8 : 20, vol = volume ? Math.min(54, height * 0.18) : 0, top = 10, bottom = height - foot - vol - (vol ? 8 : 0);
    const drawn = lines.flatMap((l) => l.v.filter((x): x is number => x !== null));
    let hi = Math.max(...candles.map((c) => c.h), ...drawn), lo = Math.min(...candles.map((c) => c.l), ...drawn);
    if (mark) { hi = Math.max(hi, mark.at); lo = Math.min(lo, mark.at); }
    const pad = (hi - lo || 1) * 0.05; hi += pad; lo -= pad;
    const step = (w - right) / n, x = (i: number) => (i + 0.5) * step, y = (p: number) => bottom - ((p - lo) / (hi - lo)) * (bottom - top);

    // Rules at round numbers.
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), tick = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? raw;
    ctx.lineWidth = 1; ctx.strokeStyle = rule; ctx.fillStyle = muted; ctx.textAlign = "left";
    for (let p = Math.ceil(lo / tick) * tick; p < hi; p += tick) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(y(p)) + 0.5); ctx.lineTo(w - right, Math.round(y(p)) + 0.5); ctx.stroke();
      ctx.fillText(money(+p.toFixed(6)), w - right + 7, y(p));
    }
    if (!blank) {
      ctx.textAlign = "center";
      const every = Math.max(1, Math.ceil(candles.length / Math.max(2, Math.floor((w - right) / 90))));
      for (let i = Math.floor(every / 2); i < candles.length; i += every) ctx.fillText(day(candles[i].t, candles.length > 200), Math.min(w - right - 26, Math.max(26, x(i))), height - 8);
    }
    if (ahead) {
      ctx.fillStyle = `color-mix(in srgb, ${hue} 7%, transparent)`; ctx.fillRect(x(candles.length) - step / 2, top, step * ahead, bottom - top);
      ctx.fillStyle = muted; ctx.textAlign = "center"; ctx.fillText("?", x(candles.length + ahead / 2), (top + bottom) / 2);
    }

    if (vol) {
      const most = Math.max(...candles.map((c) => c.v), 1), base = height - foot;
      candles.forEach((c, i) => { ctx.globalAlpha = 0.42; ctx.fillStyle = c.c >= c.o ? up : down; const h = (c.v / most) * vol; ctx.fillRect(x(i) - Math.max(0.5, step * 0.34), base - h, Math.max(1, step * 0.68), h); });
      ctx.globalAlpha = 1;
    }

    if (step < 2.6) {
      // Too many to be candles. A line is honest about what can be seen.
      ctx.beginPath(); candles.forEach((c, i) => (i ? ctx.lineTo(x(i), y(c.c)) : ctx.moveTo(x(i), y(c.c))));
      ctx.lineWidth = 1.4; ctx.strokeStyle = ink; ctx.stroke();
    } else candles.forEach((c, i) => {
      const rise = c.c >= c.o, t = y(Math.max(c.o, c.c)), b = y(Math.min(c.o, c.c)), half = Math.max(1, Math.min(7, step * 0.34)), X = Math.round(x(i)) + 0.5;
      ctx.strokeStyle = ctx.fillStyle = rise ? up : down; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X, y(c.h)); ctx.lineTo(X, t); ctx.moveTo(X, b); ctx.lineTo(X, y(c.l)); ctx.stroke();
      if (rise && half > 1.6) ctx.strokeRect(X - half, t, half * 2, Math.max(1, b - t)); else ctx.fillRect(X - half, t, half * 2, Math.max(1, b - t));
    });

    const look: [string, number[]][] = [[hue, []], [ink, []], [ink, [5, 4]]];
    lines.forEach((l, k) => {
      const [style, dash] = look[k % 3];
      ctx.strokeStyle = style; ctx.setLineDash(dash); ctx.lineWidth = 1.3; ctx.beginPath();
      let on = false;
      l.v.forEach((p, i) => { if (p === null) return; if (on) ctx.lineTo(x(i), y(p)); else { ctx.moveTo(x(i), y(p)); on = true; } });
      ctx.stroke(); ctx.setLineDash([]);
    });
    if (mark) {
      ctx.strokeStyle = hue; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(0, y(mark.at)); ctx.lineTo(w - right, y(mark.at)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = hue; ctx.textAlign = "left"; ctx.fillText(mark.text, 6, y(mark.at) - 9);
    }
    if (at !== null && candles[at]) {
      ctx.strokeStyle = muted; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x(at), top); ctx.lineTo(x(at), height - foot); ctx.moveTo(0, y(candles[at].c)); ctx.lineTo(w - right, y(candles[at].c)); ctx.stroke(); ctx.setLineDash([]);
    }
  }, [candles, lines, volume, height, ahead, mark, blank, at, w]);

  const c = candles[at ?? candles.length - 1];
  if (candles.length < 2 || !c) return null;
  const point = (px: number) => setAt(Math.max(0, Math.min(candles.length - 1, Math.floor(px / ((w - 58) / (candles.length + ahead))))));
  return (
    <figure className="cndl">
      <figcaption>
        {!blank && <b>{day(c.t)}</b>}
        <span>open <i>{money(c.o)}</i></span><span>high <i>{money(c.h)}</i></span><span>low <i>{money(c.l)}</i></span>
        <span>close <i className={c.c >= c.o ? "up" : "dn"}>{money(c.c)}</i></span>
        {volume && c.v > 0 && <span>shares <i>{big(c.v)}</i></span>}
        {lines.map((l, k) => { const p = l.v[at ?? candles.length - 1]; return <span key={l.n} className={`mean m${k}`}>{l.n} day <i>{p === null ? "not yet" : money(p)}</i></span>; })}
      </figcaption>
      <canvas
        ref={ref} style={{ height }} tabIndex={0} role="img" aria-label={label}
        onPointerMove={(e) => point(e.nativeEvent.offsetX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault(); setAt((i) => Math.max(0, Math.min(candles.length - 1, (i ?? candles.length) + (e.key === "ArrowLeft" ? -1 : 1))));
        }}
      />
    </figure>
  );
}

/** Several lines on one scale. The first is the one being asked about. */
export function Lines({ sets, height = 240, label, say = (n) => n.toFixed(0) }: {
  sets: { name: string; v: number[] }[]; height?: number; label: string; say?: (n: number) => string;
}) {
  const n = Math.max(...sets.map((s) => s.v.length));
  if (n < 2) return null;
  const all = sets.flatMap((s) => s.v), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const y = (v: number) => 4 + (1 - (v - lo) / span) * 92;
  const ends = sets.map((s, i) => ({ i, name: s.name, last: s.v[s.v.length - 1], y: y(s.v[s.v.length - 1]) })).sort((a, b) => a.y - b.y);
  // Names at the ends of lines, pushed apart where two finish together.
  const room = (17 / height) * 100;
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + room);
  const over = (ends[ends.length - 1]?.y ?? 0) - 98;
  if (over > 0) for (let i = ends.length - 1; i >= 0; i--) ends[i].y = Math.min(ends[i].y, 98 - (ends.length - 1 - i) * room);
  return (
    <div className="lns" style={{ height }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {[25, 50, 75].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} className="rule" />)}
        {sets.map((s, i) => <polyline key={s.name} className={`l${Math.min(i, 4)}`} points={s.v.map((v, k) => `${((k / (s.v.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(" ")} />)}
      </svg>
      <div>{ends.map((e) => <span key={e.name} className={`l${Math.min(e.i, 4)}`} style={{ top: `${e.y}%` }}><b>{say(e.last)}</b> {e.name}</span>)}</div>
    </div>
  );
}
