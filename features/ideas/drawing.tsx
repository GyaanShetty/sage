"use client";

import { useId, useMemo, useState } from "react";
import { FIGURES, type Figure } from "@/core/ideas/figures";

const W = 600, H = 260, N = 160;

/** An idea as a line, with the one thing in it that you can change. */
export function Drawing({ of }: { of: Figure }) {
  const p = FIGURES[of], [k, setK] = useState(p.knob.start), id = useId(), hi = typeof p.hi === "number" ? p.hi : p.hi(k);
  const y = (v: number) => Math.max(-0.05, Math.min(1.05, (v - p.lo) / (hi - p.lo)));
  const paths = useMemo(() => p.lines.map((l) => Array.from({ length: N + 1 }, (_, i) => { const x = i / N, v = l.f(x, k); return `${i ? "L" : "M"}${(x * W).toFixed(1)} ${((1 - y(v)) * H).toFixed(1)}`; }).join("")), [p, k]); // eslint-disable-line react-hooks/exhaustive-deps -- y only depends on p and k
  const at = p.mark?.(k) ?? null, said = p.said(k);
  return (
    <figure className="id-fig">
      <figcaption><b>{p.title}</b>{p.lines.length > 1 && <span className="id-keys">{p.lines.map((l) => <span key={l.name} data-quiet={l.quiet || undefined}><i />{l.name}</span>)}</span>}</figcaption>
      <div className="id-plot" role="img" aria-label={`${p.title}. ${p.y}, by ${p.x.toLowerCase()}. ${said}`}>
        <span className="y">{p.y}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>{paths.map((d, i) => <path key={p.lines[i].name} d={d} data-quiet={p.lines[i].quiet || undefined} />)}</svg>
        {at !== null && <i className="dot" style={{ left: `${at * 100}%`, top: `${(1 - y(p.lines[0].f(at, k))) * 100}%` }} />}
      </div>
      <div className="id-ends" aria-hidden><span>{p.ends[0]}</span><span>{p.x}</span><span>{p.ends[1]}</span></div>
      <div className="id-knob"><label htmlFor={id}>{p.knob.name}</label><input id={id} type="range" min={p.knob.min} max={p.knob.max} step={p.knob.step} value={k} aria-valuetext={p.knob.say(k)} onChange={(e) => setK(Number(e.target.value))} /><output htmlFor={id}>{p.knob.say(k)}</output></div>
      <p className="id-said" role="status">{said}</p>
      {p.made && <p className="k-note">This shows the shape of the idea. The numbers in it are not measurements.</p>}
    </figure>
  );
}
