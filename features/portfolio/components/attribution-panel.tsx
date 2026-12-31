"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { rupees } from "@/lib/money";
import { readJson } from "@/lib/share";

/**
 * Where the money came from.
 *
 * A book can be up while most of it is down — one position carrying the rest.
 * Total return never shows that, and it is the first thing worth knowing
 * before you add to a winner.
 */

interface Contribution {
  symbol: string; kind: string; pnl: number; pnlPct: number; weight: number; share: number;
}
interface Attribution {
  contributions: Contribution[];
  best: Contribution | null;
  worst: Contribution | null;
  totalPnl: number;
  winners: number;
  losers: number;
  drivenByOne: boolean;
  notes: string[];
}
interface Adjusted { sharpe: number | null; sortino: number | null; days: number }


export function AttributionPanel({ reloadKey }: { reloadKey?: number }) {
  const [attr, setAttr] = useState<Attribution | null>(null);
  const [adj, setAdj] = useState<Adjusted | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const j = await readJson("/api/portfolio/analytics").catch(() => null);
    if (j?.ok) { setAttr(j.data.attribution ?? null); setAdj(j.data.riskAdjusted ?? null); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);

  const rows = attr?.contributions ?? [];
  // Bars are scaled to the largest single move so the smallest one is still
  // visible; scaling to the total would flatten everything but the leader.
  const peak = Math.max(1, ...rows.map((c) => Math.abs(c.pnl)));

  return (
    <Box title="What made the difference" n={attr ? `${attr.winners} up, ${attr.losers} down` : null} className="bk-w8">
      {loading && !attr && <p className="pp-dim"><Lines label="Working out who did what" /></p>}
      {attr && rows.length === 0 && <p className="pp-dim">Needs at least one holding with a price.</p>}

      {attr && rows.length > 0 && (
        <>
          <div className="bk-drive">
            {rows.map((c) => (
              <div key={c.symbol}>
                <span>{c.symbol.replace(/\.(NS|BO)$/, "")}</span>
                <u><i className={c.pnl >= 0 ? "up" : "dn"} style={{ width: `${(Math.abs(c.pnl) / peak) * 50}%` }} /></u>
                <b className={c.pnl >= 0 ? "bk-up" : "bk-dn"}>{c.pnl > 0 ? "+" : ""}{rupees(c.pnl)}</b>
                <em>{c.weight.toFixed(0)}%</em>
              </div>
            ))}
          </div>

          <div className="pp-metrics">
            <Metric k="Gain so far" v={rupees(attr.totalPnl)} sub="if sold today" />
            <Metric
              k="Biggest driver"
              v={attr.best ? `${Math.abs(attr.best.share).toFixed(0)}%` : "—"}
              sub={attr.best?.symbol ?? "—"}
            />
            <Metric
              k="Sharpe"
              v={adj?.sharpe == null ? "—" : adj.sharpe.toFixed(2)}
              sub={adj?.sharpe == null ? `needs 20 days, has ${adj?.days ?? 0}` : "risk-adjusted"}
            />
            <Metric
              k="Sortino"
              v={adj?.sortino == null ? "—" : adj.sortino.toFixed(2)}
              sub="downside only"
            />
          </div>

          {attr.notes.length > 0 && (
            <div className="pp-warns">
              {attr.notes.map((n, i) => (
                <div key={i} className="pp-warn"><AlertTriangle className="size-3.5" /> {n}</div>
              ))}
            </div>
          )}
        </>
      )}
    </Box>
  );
}
