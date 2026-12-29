"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { spreadOf } from "@/core/crowler/spread";
import type { Row } from "./skyline";

/** How far they all moved. A day can average nothing with half the market down three per cent. */
export function Spread({ rows }: { rows: Row[] }) {
  const bins = useMemo(() => spreadOf(rows.map((r) => r[2])), [rows]);
  const [on, setOn] = useState<number | null>(null);
  const most = Math.max(1, ...bins.map((b) => b.n)), top = bins.reduce((a, b, i) => (b.n > bins[a].n ? i : a), 0), at = bins[on ?? top];
  return (
    <section className="k-card">
      <header className="k-h"><h2>How far they moved</h2></header>
      <div className="cw-bins" onPointerLeave={() => setOn(null)}>
        {bins.map((b, i) => <button key={b.say} className={b.side} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} aria-label={`${b.n} companies ${b.say}`}><i style={{ height: `${b.n ? Math.max(1.5, (b.n / most) * 100) : 0}%`, "--i": i } as CSSProperties} /></button>)}
      </div>
      <div className="cw-axis" aria-hidden><span>−8%</span><span>−4%</span><span>0</span><span>+4%</span><span>+8%</span></div>
      <p className="cw-binsay" aria-live="off">{on === null ? "Most of them, " : ""}{at.n.toLocaleString("en-IN")} {on === null ? at.say : `companies ${at.say}`}</p>
    </section>
  );
}
