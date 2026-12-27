"use client";

import { useId, type ReactNode } from "react";
import { rupees } from "@/lib/money";

/** What the benches are built from: a knob, a figure, a curve. */

export const pct = (n: number, d = 1) => `${n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(d)}%`;
/** Large sums said the way they are said here. */
export const lakh = (n: number): string => (Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(2)} lakh` : rupees(n));

export function Knob({ label, value, set, min, max, step = 1, say }: { label: string; value: number; set: (n: number) => void; min: number; max: number; step?: number; say: (n: number) => string }) {
  const id = useId();
  return (
    <div className="ms-knob">
      <label htmlFor={id}>{label}</label><output htmlFor={id}>{say(value)}</output>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={say(value)}
        style={{ "--at": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))}
      />
    </div>
  );
}

export function Pick<T extends string>({ label, value, set, of }: { label: string; value: T; set: (v: T) => void; of: readonly (readonly [T, string])[] }) {
  return <div className="pick" role="group" aria-label={label}>{of.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => set(v)}>{l}</button>)}</div>;
}

export const Knobs = ({ children }: { children: ReactNode }) => <div className="ms-knobs">{children}</div>;

/** The answer. The first is the one the bench is about. */
export function Outs({ of, note }: { of: { k: string; v: string; tone?: "up" | "dn" }[]; note?: string }) {
  return (
    <div className="ms-outs" aria-live="polite">
      <dl>{of.map((o) => <div key={o.k}><dt>{o.k}</dt><dd className={o.tone}>{o.v}</dd></div>)}</dl>
      {note && <p>{note}</p>}
    </div>
  );
}

/** One curve, with the place you are standing marked on it. Losses hang below the line in red. */
export function Curve({ from, to, f, at, x, y, floor = false, label, height = 190 }: {
  from: number; to: number; f: (x: number) => number; at?: number; x: (n: number) => string; y: (n: number) => string;
  /** Draw nought as a line, and colour either side of it. */
  floor?: boolean; label: string; height?: number;
}) {
  const N = 120, pts = Array.from({ length: N + 1 }, (_, i) => { const X = from + ((to - from) * i) / N; return [X, f(X)] as const; }).filter(([, v]) => Number.isFinite(v));
  const vs = pts.map((p) => p[1]).concat(floor ? [0] : []), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const px = (X: number) => ((X - from) / (to - from)) * 100, py = (v: number) => 6 + (1 - (v - lo) / span) * 88;
  const line = pts.map(([X, v], i) => `${i ? "L" : "M"}${px(X).toFixed(2)} ${py(v).toFixed(2)}`).join("");
  const id = useId().replace(/:/g, ""), zero = py(0), here = at === undefined ? null : f(at);
  return (
    <figure className="ms-curve" role="img" aria-label={label}>
      <div style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {floor && <defs><clipPath id={`u${id}`}><rect x="0" y="0" width="100" height={zero} /></clipPath><clipPath id={`d${id}`}><rect x="0" y={zero} width="100" height={100 - zero} /></clipPath></defs>}
          {floor ? <><line x1="0" x2="100" y1={zero} y2={zero} className="zero" /><path d={line} className="up" clipPath={`url(#u${id})`} /><path d={line} className="dn" clipPath={`url(#d${id})`} /></> : <path d={line} />}
          {at !== undefined && <line x1={px(at)} x2={px(at)} y1="0" y2="100" className="here" />}
        </svg>
        {at !== undefined && here !== null && Number.isFinite(here) && <i className="dot" style={{ left: `${px(at)}%`, top: `${py(here)}%` }}><b className={px(at) > 62 ? "l" : ""}>{y(here)}</b></i>}
        {!(here !== null && py(here) < 18 && px(at!) > 70) && <span className="hi">{y(hi)}</span>}{!(here !== null && py(here) > 80 && px(at!) > 70) && <span className="lo">{y(lo)}</span>}
      </div>
      <figcaption><span>{x(from)}</span><span>{x(to)}</span></figcaption>
    </figure>
  );
}

/** Two amounts over the years, one inside the other. */
export function Grown({ path, height = 200, label }: { path: { year: number; put: number; end: number }[]; height?: number; label: string }) {
  const top = Math.max(1, ...path.map((p) => Math.max(p.end, p.put)));
  const n = path.length - 1;
  return (
    <figure className="ms-grown" role="img" aria-label={label}>
      <div style={{ height }}>
        {path.slice(1).map((p) => <i key={p.year} style={{ height: `${(Math.max(p.end, p.put) / top) * 100}%` }}><b style={{ height: `${(Math.min(p.put, p.end) / Math.max(p.end, p.put)) * 100}%` }} /></i>)}
      </div>
      <figcaption><span>Year 1</span><span><i className="k1" /> put in <i className="k2" /> grown</span><span>Year {n}</span></figcaption>
    </figure>
  );
}
