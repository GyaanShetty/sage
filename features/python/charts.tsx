"use client";

import { useMemo, useState } from "react";
import type { Rich, Table } from "./run";
import "./python.css";

type Cell = Table["rows"][number][number];
/** One way of writing a whole column: paise on all of them or none, and no comma in a year. */
function writer(col: Cell[]): (v: Cell) => string {
  const ns = col.filter((v): v is number => typeof v === "number"), parts = ns.some((n) => !Number.isInteger(n)), group = parts || ns.some((n) => Math.abs(n) >= 10_000);
  const f = new Intl.NumberFormat("en-IN", { useGrouping: group, minimumFractionDigits: parts ? 2 : 0, maximumFractionDigits: 2 });
  return (v) => (v === null ? "" : typeof v === "number" ? f.format(v) : String(v));
}

function Sheet({ t }: { t: Table }) {
  const [all, setAll] = useState(false), say = useMemo(() => t.cols.map((_, i) => writer(t.rows.map((r) => r[i]))), [t]), rows = all ? t.rows : t.rows.slice(0, 12), right = t.cols.map((_, i) => t.rows.some((r) => typeof r[i] === "number") && t.rows.every((r) => r[i] === null || typeof r[i] === "number"));
  return (
    <figure className="py-sheet">
      {t.title && <figcaption>{t.title}</figcaption>}
      <div tabIndex={0} role="region" aria-label={t.title || "Table"}><table><thead><tr>{t.cols.map((c, i) => <th key={i} className={right[i] ? "n" : ""} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={right[j] ? "n" : ""}>{say[j]?.(v)}</td>)}</tr>)}</tbody></table></div>
      {t.rows.length > 12 && <button className="act" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${t.rows.length} rows`}{all || t.of === t.rows.length ? "" : ` of ${t.of}`}</button>}
    </figure>
  );
}

/** What a program left besides its words. */
export function Charts({ rich }: { rich: Rich[] }) {
  return <>{rich.map((r, i) => (r.table ? <Sheet key={i} t={r.table} /> : (
    // eslint-disable-next-line @next/next/no-img-element -- made here a moment ago
    <figure key={i} className="py-chart"><a href={`data:image/png;base64,${r.png}`} download={`chart-${i + 1}.png`} title="Save this chart"><img src={`data:image/png;base64,${r.png}`} alt={`Chart ${i + 1}`} /></a></figure>
  )))}</>;
}
