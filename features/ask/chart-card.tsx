"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Pin } from "lucide-react";
import { Trend } from "@/components/kit";
import { SERIES, sayHalf, sayValue, specId, spanSaid, type Chart, type Group, type Half, type Spec } from "@/core/chart";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import "@/components/kit.css";
import "./ask.css";

const SPANS = [7, 30, 90, 365];
const BY: Record<Group, string> = { day: "Days", week: "Weeks", month: "Months", weekday: "Weekdays" };

function Line({ h, spec, height, bare }: { h: Half; spec: Spec; height: number; bare?: boolean }) {
  return (
    <div className="ak-line">
      {spec.against && <b>{h.name}</b>}
      <Trend dots={h.dots} bars={h.bars} height={height} label={`${h.name}, ${spanSaid(spec.days)}`} say={(n) => sayValue(h.id, n)} />
      {!bare && <p>{sayHalf(h, spec)}</p>}
    </div>
  );
}

/** Two things on two charts, one above the other, over the same days. Never two scales on one. */
export function Drawn({ chart, height = 150, bare }: { chart: Chart; height?: number; bare?: boolean }) {
  const { link, spec } = chart;
  return (
    <>
      {chart.halves.map((h) => <Line key={h.id} h={h} spec={spec} height={chart.halves.length > 1 ? Math.round(height * 0.78) : height} bare={bare} />)}
      {link && !bare && (
        <div className="ak-link">
          <p>{link.say}</p>
          {link.split && spec.against && (
            <dl>
              <div><dt>{SERIES[spec.series].name} at {sayValue(spec.series, link.split.at)} or more</dt><dd>{sayValue(spec.against, link.split.high)}</dd></div>
              <div><dt>Below that</dt><dd>{sayValue(spec.against, link.split.low)}</dd></div>
            </dl>
          )}
        </div>
      )}
    </>
  );
}

/** A chart in an answer. It can be turned over without asking again, and kept on Home. */
export function ChartCard({ chart: first }: { chart: Chart }) {
  const [spec, setSpec] = useState(first.spec), same = specId(spec) === first.id;
  const f = useFeed<Chart>(same ? null : `/api/chart?id=${encodeURIComponent(specId(spec))}`), chart = same ? first : f.data?.id === specId(spec) ? f.data : null;
  const [kept, setKept] = useState<"" | "busy" | "on" | string>("");
  useEffect(() => setKept(""), [spec]);
  const pin = async () => {
    setKept("busy");
    const r = await fetch("/api/home/yours", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: specId(spec) }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setKept("on"); sound.success(); notifyDataChanged("yours"); } else setKept(r?.error ?? "It was not pinned. Try again.");
  };
  return (
    <article className="ak-card">
      <header><h3>{(chart ?? first).title}</h3><Link href={SERIES[spec.series].href} aria-label={`Open ${SERIES[spec.series].name}`}><ArrowUpRight aria-hidden /></Link></header>
      {chart ? <Drawn chart={chart} /> : <p className="ak-wait">{f.failed ? "That one could not be read. Try another." : "Adding it up"}</p>}
      <footer>
        <div className="ak-seg" role="group" aria-label="How far back">{SPANS.map((d) => <button key={d} aria-pressed={spec.days === d} onClick={() => setSpec({ ...spec, days: d, by: d === 365 && spec.by === "day" ? "week" : d < 60 && spec.by === "month" ? "week" : spec.by })}>{d === 365 ? "1y" : `${d}d`}</button>)}</div>
        <select value={spec.by} onChange={(e) => setSpec({ ...spec, by: e.target.value as Group })} aria-label="Grouped by">
          {(Object.keys(BY) as Group[]).filter((g) => (g !== "day" || spec.days <= 92) && (g !== "month" || spec.days >= 60)).map((g) => <option key={g} value={g}>{BY[g]}</option>)}
        </select>
        <button className="ak-do" onClick={() => void pin()} disabled={kept === "busy" || kept === "on"}>{kept === "on" ? <><Check aria-hidden /> On Home</> : <><Pin aria-hidden /> Pin to Home</>}</button>
      </footer>
      {kept && kept !== "busy" && kept !== "on" && <p className="k-err" role="alert">{kept}</p>}
    </article>
  );
}
