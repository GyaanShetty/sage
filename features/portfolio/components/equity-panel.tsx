"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";

interface Point { day: string; value: number }
interface History {
  series: { day: string; value: number; cost: number; pnl: number }[];
  normalised: Point[];
  benchmark: Point[];
  benchmarkSymbol: string | null;
  periodPct: number | null;
  benchPct: number | null;
  alpha: number | null;
  points: number;
}

const RANGES = [
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "1 year", days: 365 },
];
const BENCHMARKS = [
  { label: "Nifty", symbol: "^NSEI" },
  { label: "S&P", symbol: "^GSPC" },
  { label: "BTC", symbol: "BTC-USD" },
  { label: "None", symbol: "" },
];

const pct = (n: number | null) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);

/** Equity curve with an optional benchmark overlay, both indexed to 100. */
export function EquityPanel() {
  const [days, setDays] = useState(90);
  const [bench, setBench] = useState("^NSEI");
  const [h, setH] = useState<History | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const j = await readJson(`/api/portfolio/history?days=${days}&benchmark=${encodeURIComponent(bench)}`).catch(() => null);
    setH(j?.ok ? j.data : null);
    setLoading(false);
  }, [days, bench]);
  useEffect(() => { load(); }, [load]);

  const mine = h?.normalised ?? [];
  const bm = h?.benchmark ?? [];
  const all = [...mine.map((p) => p.value), ...bm.map((p) => p.value)];
  const min = all.length ? Math.min(...all) : 90;
  const max = all.length ? Math.max(...all) : 110;
  const pad = (max - min) * 0.12 || 4;
  const lo = min - pad, hi = max + pad;

  const path = (pts: Point[]) => {
    if (pts.length < 2) return "";
    return pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * 100;
      const y = 100 - ((p.value - lo) / (hi - lo)) * 100;
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(" ");
  };

  const up = (h?.periodPct ?? 0) >= 0;

  /**
   * Hover inspection.
   *
   * A line chart you cannot interrogate is a picture of data rather than an
   * instrument: the shape is legible but no individual day is. The crosshair
   * snaps to the nearest sample rather than following the pointer freely, so
   * the readout always names a real observation instead of an interpolation.
   */
  const [probe, setProbe] = useState<number | null>(null);
  const xy = (i: number) => ({
    x: (i / Math.max(mine.length - 1, 1)) * 100,
    y: 100 - ((mine[i].value - lo) / (hi - lo)) * 100,
  });
  const onProbe = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mine.length < 2) return;
    const r = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - r.left) / r.width;
    setProbe(Math.max(0, Math.min(mine.length - 1, Math.round(frac * (mine.length - 1)))));
  };

  return (
    <Box className="bk-w8">
      <div className="pg-box-h pp-bar">
        <h2>Worth over time</h2>
        <div className="pick" role="group" aria-label="How far back">
          {RANGES.map((r) => <button key={r.days} onClick={() => setDays(r.days)} aria-pressed={days === r.days}>{r.label}</button>)}
        </div>
        <select value={bench} onChange={(e) => setBench(e.target.value)} className="fld" aria-label="Compare with">
          {BENCHMARKS.map((b) => <option key={b.symbol} value={b.symbol}>{b.symbol ? `against ${b.label}` : "on its own"}</option>)}
        </select>
      </div>

      {loading && !h && <p className="pp-dim"><Lines label="Reading its history" /></p>}

      {h && mine.length < 2 && (
        <p className="pp-dim">
          The total is recorded once a day, so this line draws itself from here on.
          {h.points === 1 ? " One day so far." : ` ${h.points} days so far.`}
        </p>
      )}

      {h && mine.length >= 2 && (
        <>
          <div
            className="pp-chartwrap"
            onPointerMove={onProbe}
            onPointerLeave={() => setProbe(null)}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pp-chart">
              {[25, 50, 75].map((y) => <line key={y} x1="0" y1={y} x2="100" y2={y} className="pp-grid" />)}
              {bm.length >= 2 && <path d={path(bm)} className="pp-bench" vectorEffect="non-scaling-stroke" />}
              <path d={path(mine)} className={cn("pp-mine", up ? "up" : "dn")} vectorEffect="non-scaling-stroke" />

              {probe !== null && (
                <line x1={xy(probe).x} y1="0" x2={xy(probe).x} y2="100" className="pp-cross" />
              )}

            </svg>

            {/**
             * The endpoint marker lives outside the SVG on purpose.
             *
             * The chart uses preserveAspectRatio="none" on a 100x100 viewBox
             * stretched across a wide, short box — which is right for the line
             * (it fills the space) and fatal for anything meant to be round:
             * a <circle> inside it comes out as a flat ellipse. Positioning
             * the dot in HTML keeps it circular at any panel width.
             *
             * The latest value is the single most-read number on a time
             * series, so it gets a mark rather than just the end of a stroke.
             */}
            {mine.length >= 2 && (() => {
              const { x, y } = xy(probe ?? mine.length - 1);
              return (
                <span
                  className={cn("pp-dot", !up && "dn")}
                  style={{ left: `calc(8px + ${x}% * (100% - 42px) / 100%)`, top: `calc(8px + ${y}% * (100% - 22px) / 100%)` }}
                  aria-hidden="true"
                />
              );
            })()}

            {probe !== null && mine[probe] && (
              <span className="pp-readout">
                {mine[probe].value.toFixed(1)}
                {/* The day key as stored — already the owner's calendar day,
                    so it needs no re-derivation through a timezone. */}
                <span style={{ color: "var(--subtle)", marginLeft: 8 }}>{mine[probe].day}</span>
              </span>
            )}

            <span className="pp-axis top">{hi.toFixed(0)}</span>
            <span className="pp-axis bottom">{lo.toFixed(0)}</span>

            {/* Two series are never told apart by colour alone. */}
            <div className="pp-legend">
              <span><i className={up ? "" : "dn"} /> yours</span>
              {bm.length >= 2 && <span><i className="bench" /> {BENCHMARKS.find((b) => b.symbol === h.benchmarkSymbol)?.label ?? h.benchmarkSymbol}</span>}
            </div>
          </div>
          <div className="pp-metrics">
            <Metric k="Yours" v={pct(h.periodPct)} sub={`${h.points} days`} tone={up ? "up" : "down"} />
            {h.benchmarkSymbol && <Metric k={BENCHMARKS.find((b) => b.symbol === h.benchmarkSymbol)?.label ?? "Benchmark"} v={pct(h.benchPct)} sub="same days" />}
            {h.benchmarkSymbol && <Metric k="Ahead by" v={pct(h.alpha)} sub="the part that was you" tone={(h.alpha ?? 0) >= 0 ? "up" : "down"} />}
          </div>
        </>
      )}
    </Box>
  );
}
