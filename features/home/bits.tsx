"use client";

/** Small pieces the tiles and the instrument strip share. */

import type { ReactNode } from "react";
import { agoShort } from "@/lib/ago";

export const ago = (iso: string) => { const s = agoShort(iso, Date.now()); return s === "now" ? "just now" : s === "never" ? "" : `${s} ago`; };
export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** What a tile says when it has no picture to draw. One line, and what to do. */
export function Blank({ children, act }: { children: ReactNode; act?: ReactNode }) {
  return <div className="tl-blank"><p>{children}</p>{act}</div>;
}

/** An area with its line. Nulls are gaps in the record and are skipped. */
export function Area({ values, tone = "steel", floor = false }: { values: number[]; tone?: "steel" | "wine"; floor?: boolean }) {
  if (values.length < 2) return null;
  const lo = floor ? 0 : Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(38 - ((v - lo) / span) * 34).toFixed(2)}`);
  return (
    <svg className={`ar ${tone}`} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden>
      <path className="f" d={`M0,40L${pts.join("L")}L100,40Z`} /><path className="l" d={`M${pts.join("L")}`} />
    </svg>
  );
}

/** Three-quarters of a circle, filled to `part`. */
export function Gauge({ part, children, label }: { part: number; children: ReactNode; label: string }) {
  const len = 2 * Math.PI * 42 * 0.75;
  return (
    <div className="gg" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden>
        {Array.from({ length: 37 }, (_, i) => {
          const a = ((135 + i * 7.5) * Math.PI) / 180;
          // Rounded: the last decimal of a cosine differs between Node and a
          // browser, and React calls that a hydration error.
          const at = (r: number) => [(50 + Math.cos(a) * r).toFixed(2), (50 + Math.sin(a) * r).toFixed(2)];
          const [x1, y1] = at(36), [x2, y2] = at(i % 6 ? 32 : 29);
          return <line key={i} className={i / 36 <= part && part > 0 ? "on" : ""} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
        <circle className="gb" cx="50" cy="50" r="42" strokeDasharray={`${len} 999`} transform="rotate(135 50 50)" />
        <circle className="fg" cx="50" cy="50" r="42" strokeDasharray={`${len * Math.min(1, Math.max(0, part))} 999`} transform="rotate(135 50 50)" />
      </svg>
      <div className="gg-in">{children}</div>
    </div>
  );
}
