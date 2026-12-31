"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, FlaskConical } from "lucide-react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { priced, rupees } from "@/lib/money";
import { cn } from "@/lib/utils";
import { asArray } from "@/lib/as-array";
import { readJson } from "@/lib/share";

interface Alert {
  id: string; symbol: string; kind: string; condition: string;
  value: number; enabled: boolean; description: string;
}
interface WhatIf {
  symbol: string; amount: number; units: number | null; currency: string; entryPrice: number; entryDay: string;
  exitPrice: number; exitDay: string; finalValue: number; pnl: number; pnlPct: number;
  maxDrawdownPct: number; peakValue: number; peakDay: string;
}


/** Price alerts plus a "what if I'd bought" back-test, side by side. */
export function AlertsPanel() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [a, setA] = useState({ symbol: "", kind: "crypto", condition: "above", value: "" });
  const [busy, setBusy] = useState(false);

  const [w, setW] = useState({ symbol: "NVDA", amount: "10000", range: "1y" });
  const [wi, setWi] = useState<WhatIf | null>(null);
  const [wErr, setWErr] = useState<string | null>(null);
  const [wBusy, setWBusy] = useState(false);

  const load = useCallback(async () => {
    const j = await readJson("/api/portfolio/alerts").catch(() => null);
    setAlerts(asArray(j?.data));
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!a.symbol.trim() || !a.value) return;
    setBusy(true);
    await fetch("/api/portfolio/alerts", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...a, value: Number(a.value) }),
    }).catch(() => {});
    setA({ symbol: "", kind: "crypto", condition: "above", value: "" });
    setBusy(false); load();
  };
  const toggle = async (x: Alert) => {
    setAlerts((p) => p.map((y) => (y.id === x.id ? { ...y, enabled: !y.enabled } : y)));
    await fetch("/api/portfolio/alerts", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: x.id, enabled: !x.enabled }),
    }).catch(() => {});
  };
  const del = async (id: string) => {
    setAlerts((p) => p.filter((x) => x.id !== id));
    await fetch(`/api/portfolio/alerts?id=${id}`, { method: "DELETE" }).catch(() => {});
  };

  const runWhatIf = async () => {
    setWBusy(true); setWErr(null); setWi(null);
    const j = await readJson(`/api/portfolio/whatif?symbol=${encodeURIComponent(w.symbol)}&amount=${w.amount}&range=${w.range}`).catch(() => null);
    if (j?.ok) setWi(j.data); else setWErr(j?.error ?? "Couldn't price that.");
    setWBusy(false);
  };

  return (
    <>
      <Box title="Tell me when" className="bk-w6">
        <div className="pp-form">
          <input aria-label="Symbol" placeholder="Symbol" value={a.symbol} onChange={(e) => setA({ ...a, symbol: e.target.value })} />
          <select aria-label="Stock or crypto" value={a.kind} onChange={(e) => setA({ ...a, kind: e.target.value })}><option value="crypto">Crypto</option><option value="stock">Stock</option></select>
          <select aria-label="Tell me when it" value={a.condition} onChange={(e) => setA({ ...a, condition: e.target.value })}>
            <option value="above">rises above</option><option value="below">falls below</option>
            <option value="pct_up">gains %/day</option><option value="pct_down">drops %/day</option>
          </select>
          <input type="number" aria-label="Value" placeholder="Value" value={a.value} onChange={(e) => setA({ ...a, value: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} />
          <button onClick={add} disabled={busy} className="act go"><Plus className="size-3.5" /> Add</button>
        </div>
        <div className="pp-rows">
          {alerts.map((x) => (
            <div key={x.id} className="pp-row">
              <button onClick={() => toggle(x)} className={cn("pp-toggle", x.enabled && "on")} role="switch" aria-checked={x.enabled} aria-label={x.description}><i /></button>
              <span className="pp-rsym" style={{ flex: 1 }}>{x.description}</span>
              <button onClick={() => del(x.id)} className="bk-x" aria-label="Remove" title="Remove"><Trash2 className="size-3.5" /></button>
            </div>
          ))}
          {!alerts.length && <p className="pp-dim">Nothing watched. A price that crosses a line you set here arrives as a notification.</p>}
        </div>
      </Box>

      <Box title="What if I had bought" className="bk-w6">
        <div className="pp-form">
          <input aria-label="Symbol" placeholder="Symbol" value={w.symbol} onChange={(e) => setW({ ...w, symbol: e.target.value })} />
          <input type="number" aria-label="Amount in rupees" placeholder="Amount in rupees" value={w.amount} onChange={(e) => setW({ ...w, amount: e.target.value })} />
          <select aria-label="How far back" value={w.range} onChange={(e) => setW({ ...w, range: e.target.value })}>
            {["1mo", "3mo", "6mo", "1y", "2y", "5y"].map((r) => <option key={r} value={r}>{r} ago</option>)}
          </select>
          <button onClick={runWhatIf} disabled={wBusy || !w.symbol.trim()} className="act go">
            {wBusy ? <i className="spin-b" /> : <FlaskConical className="size-3.5" />} Run
          </button>
        </div>
        {wErr && <p className="pp-dim">{wErr}</p>}
        {wi && (
          <>
            <div className="pp-metrics">
              <Metric k="Worth now" v={rupees(wi.finalValue)} sub={`from ${rupees(wi.amount)}`} />
              <Metric k="Gain" v={`${wi.pnl >= 0 ? "+" : ""}${wi.pnlPct.toFixed(1)}%`} sub={rupees(wi.pnl)} tone={wi.pnl < 0 ? "warn" : undefined} />
              <Metric k="At its best" v={rupees(wi.peakValue)} sub={wi.peakDay} />
              <Metric k="Worst dip" v={`${wi.maxDrawdownPct.toFixed(1)}%`} sub="along the way" tone={wi.maxDrawdownPct < -25 ? "warn" : undefined} />
            </div>
            <p className="pp-dim">
              {wi.units == null ? "Bought" : `${wi.units.toFixed(wi.units < 10 ? 4 : 1)} of them`} at {priced(wi.entryPrice, wi.currency)} on {wi.entryDay}, now {priced(wi.exitPrice, wi.currency)}.
              Ignores fees, taxes and dividends.
            </p>
          </>
        )}
        {!wi && !wErr && !wBusy && <p className="pp-dim">Any symbol, any amount, priced against what really happened.</p>}
      </Box>
    </>
  );
}
