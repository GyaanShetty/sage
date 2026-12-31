"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { rupees } from "@/lib/money";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";

interface Risk {
  volatility: number | null;
  maxDrawdown: number | null;
  concentration: number;
  topWeight: number;
  topSymbol: string | null;
  cryptoWeight: number;
  bestDay: number | null;
  worstDay: number | null;
  warnings: string[];
}
interface Leg {
  symbol: string; kind: string; currentPct: number; targetPct: number;
  driftPct: number; deltaValue: number; action: "buy" | "trim" | "hold";
}

const n1 = (v: number | null) => (v == null ? "—" : v.toFixed(1));

/** Risk profile plus an equal-weight rebalancing plan. */
export function RiskPanel({ reloadKey }: { reloadKey?: number }) {
  const [risk, setRisk] = useState<Risk | null>(null);
  const [legs, setLegs] = useState<Leg[]>([]);
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const j = await readJson("/api/portfolio/analytics").catch(() => null);
    if (j?.ok) { setRisk(j.data.risk); setLegs(j.data.rebalance ?? []); setPoints(j.data.historyPoints ?? 0); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load, reloadKey]);

  const drifted = legs.filter((l) => l.action !== "hold");

  return (
    <>
      <Box title="Risk" className="bk-w6">
        {loading && !risk && <p className="pp-dim"><Lines label="Measuring the book" /></p>}
        {risk && (
          <>
            <div className="pp-metrics">
              <Metric k="Volatility" v={risk.volatility == null ? "—" : `${n1(risk.volatility)}%`} sub="over a year" />
              <Metric k="Worst fall" v={risk.maxDrawdown == null ? "—" : `${n1(risk.maxDrawdown)}%`} sub="peak to trough" tone={risk.maxDrawdown != null && risk.maxDrawdown < -20 ? "warn" : undefined} />
              <Metric k="Largest holding" v={`${n1(risk.topWeight)}%`} sub={risk.topSymbol ?? "—"} tone={risk.topWeight > 40 ? "warn" : undefined} />
              <Metric k="In crypto" v={`${n1(risk.cryptoWeight)}%`} sub="of the total" tone={risk.cryptoWeight > 60 ? "warn" : undefined} />
            </div>
            {risk.volatility == null && (
              <p className="pp-dim">Volatility and the worst fall need about a week of daily values. {points} so far.</p>
            )}
            {risk.warnings.length > 0 && (
              <div className="pp-warns">
                {risk.warnings.map((w, i) => (
                  <div key={i} className="pp-warn"><AlertTriangle className="size-3.5" /> {w}</div>
                ))}
              </div>
            )}
            {!risk.warnings.length && risk.volatility != null && (
              <p className="pp-ok">Nothing alarming in the shape of it right now.</p>
            )}
          </>
        )}
      </Box>

      <Box title="Rebalance" n="towards equal shares" className="bk-w6">
        {!legs.length && !loading && <p className="pp-dim">Needs at least one holding with a price.</p>}
        {legs.length > 0 && !drifted.length && <p className="pp-ok">Every holding is within 5% of an equal share. Nothing to do.</p>}
        {drifted.length > 0 && (
          <div className="pp-legs">
            {drifted.map((l) => (
              <div key={l.symbol} className="pp-leg">
                <span className={cn("pp-legact", l.action)}>{l.action}</span>
                <span className="pp-legsym">{l.symbol}</span>
                <span className="pp-legbar">
                  <i style={{ width: `${Math.min(100, l.currentPct)}%` }} />
                  <b style={{ left: `${Math.min(100, l.targetPct)}%` }} />
                </span>
                <span className="pp-legpct">{l.currentPct.toFixed(0)}% → {l.targetPct.toFixed(0)}%</span>
                <span className={cn("pp-legval", l.deltaValue >= 0 ? "bk-up" : "bk-dn")}>{rupees(l.deltaValue)}</span>
              </div>
            ))}
          </div>
        )}
      </Box>
    </>
  );
}
