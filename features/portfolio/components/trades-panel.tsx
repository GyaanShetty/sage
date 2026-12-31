"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Download, Coins } from "lucide-react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { rupees } from "@/lib/money";
import { cn } from "@/lib/utils";

interface Trade { id: string; symbol: string; kind: string; side: string; qty: number; price: number; fees: number; date: string }
interface Income { id: string; symbol: string; kind: string; amount: number; date: string }
interface Lot { symbol: string; kind: string; qty: number; proceeds: number; costBasis: number; pnl: number; openedAt: string | null; closedAt: string; term: "short" | "long" }
interface Agg { proceeds: number; costBasis: number; pnl: number; count: number }
interface Report { fy: string; shortTerm: Agg; longTerm: Agg; income: number; lots: Lot[] }
interface Data { trades: Trade[]; income: Income[]; realized: Lot[]; realizedTotal: number; incomeTotal: number; report: Report; years: string[]; skipped: string[] }


/** Trade log, FIFO-realized P&L, income, and an Indian-FY capital-gains view. */
export function TradesPanel({ onChange }: { onChange?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [fy, setFy] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"trades" | "income" | "tax">("trades");
  const [t, setT] = useState({ symbol: "", kind: "crypto", side: "buy", qty: "", price: "", fees: "" });
  const [inc, setInc] = useState({ symbol: "", kind: "dividend", amount: "" });

  const load = useCallback(async (year?: string) => {
    const j = await fetch(`/api/portfolio/trades${year ? `?fy=${year}` : ""}`).then((r) => r.json()).catch(() => null);
    if (j?.ok) { setD(j.data); if (!year) setFy(j.data.report.fy); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addTrade = async () => {
    if (!t.symbol.trim() || !t.qty) return;
    setBusy(true);
    await fetch("/api/portfolio/trades", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...t, qty: Number(t.qty), price: Number(t.price), fees: Number(t.fees) || 0 }),
    }).catch(() => {});
    setT({ symbol: "", kind: "crypto", side: "buy", qty: "", price: "", fees: "" });
    setBusy(false); load(fy); onChange?.();
  };
  const addIncome = async () => {
    if (!inc.symbol.trim() || !inc.amount) return;
    setBusy(true);
    await fetch("/api/portfolio/trades", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ entry: "income", ...inc, amount: Number(inc.amount) }),
    }).catch(() => {});
    setInc({ symbol: "", kind: "dividend", amount: "" });
    setBusy(false); load(fy); onChange?.();
  };
  const del = async (id: string, entry?: "income") => {
    await fetch(`/api/portfolio/trades?id=${id}${entry ? "&entry=income" : ""}`, { method: "DELETE" }).catch(() => {});
    load(fy); onChange?.();
  };

  const exportTax = () => {
    if (!d) return;
    const rows = [["symbol", "kind", "qty", "openedAt", "closedAt", "term", "proceeds", "costBasis", "pnl"]];
    for (const l of d.report.lots) {
      rows.push([l.symbol, l.kind, String(l.qty), l.openedAt?.slice(0, 10) ?? "", l.closedAt.slice(0, 10), l.term,
        l.proceeds.toFixed(2), l.costBasis.toFixed(2), l.pnl.toFixed(2)]);
    }
    const csv = rows.map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `sage-capital-gains-${d.report.fy}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box className="bk-w8">
      <div className="pg-box-h pp-bar">
        <h2>Trades</h2>
        <div className="pick" role="group" aria-label="Show">
          {([["trades", "Trades"], ["income", "Income"], ["tax", "Tax year"]] as const).map(([x, label]) => <button key={x} onClick={() => setTab(x)} aria-pressed={tab === x}>{label}</button>)}
        </div>
      </div>

      {d && (
        <div className="pp-metrics">
          <Metric k="Banked" v={rupees(d.realizedTotal)} sub="from what was sold" tone={d.realizedTotal < 0 ? "down" : d.realizedTotal > 0 ? "up" : undefined} />
          <Metric k="Income" v={rupees(d.incomeTotal)} sub="dividends and staking" />
          <Metric k="Closed" v={String(d.realized.length)} sub={d.realized.length === 1 ? "lot" : "lots"} />
        </div>
      )}

      {!!d?.skipped?.length && <p className="pp-dim">Left out, with no exchange rate just now: {d.skipped.join(", ")}.</p>}

      {tab === "trades" && (
        <>
          <div className="pp-form">
            <input aria-label="Symbol" placeholder="Symbol" value={t.symbol} onChange={(e) => setT({ ...t, symbol: e.target.value })} />
            <select aria-label="Bought or sold" value={t.side} onChange={(e) => setT({ ...t, side: e.target.value })}><option value="buy">Buy</option><option value="sell">Sell</option></select>
            <select aria-label="Stock or crypto" value={t.kind} onChange={(e) => setT({ ...t, kind: e.target.value })}><option value="crypto">Crypto</option><option value="stock">Stock</option></select>
            <input type="number" aria-label="Qty" placeholder="Qty" value={t.qty} onChange={(e) => setT({ ...t, qty: e.target.value })} />
            <input type="number" aria-label="Price" placeholder="Price" value={t.price} onChange={(e) => setT({ ...t, price: e.target.value })} />
            <input type="number" aria-label="Fees" placeholder="Fees" value={t.fees} onChange={(e) => setT({ ...t, fees: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addTrade()} />
            <button onClick={addTrade} disabled={busy} className="act go">{busy ? <i className="spin-b" /> : <Plus className="size-3.5" />} Log</button>
          </div>
          <div className="pp-rows">
            {(d?.trades ?? []).slice(0, 12).map((x) => (
              <div key={x.id} className="pp-row">
                <span className={cn("pp-side", x.side)}>{x.side}</span>
                <span className="pp-rsym">{x.symbol}</span>
                <span className="pp-rnum">{x.qty} @ {x.price}</span>
                <span className="pp-rdate">{x.date.slice(0, 10).slice(5)}</span>
                <button onClick={() => del(x.id)} className="bk-x" aria-label="Remove" title="Remove"><Trash2 className="size-3.5" /></button>
              </div>
            ))}
            {d && !d.trades.length && <p className="pp-dim">No trades logged. Add buys and sells and the gain is worked out first in, first out.</p>}
          </div>
          {(d?.realized.length ?? 0) > 0 && (
            <div className="pp-rows">
              <span className="pp-sub">Closed</span>
              {d!.realized.slice(0, 6).map((l, i) => (
                <div key={i} className="pp-row">
                  <span className={cn("pp-term", l.term)}>{l.term}</span>
                  <span className="pp-rsym">{l.symbol}</span>
                  <span className="pp-rnum">{l.qty.toFixed(4)}</span>
                  <span className={cn("pp-rnum", l.pnl >= 0 ? "bk-up" : "bk-dn")}>{rupees(l.pnl)}</span>
                  <span className="pp-rdate">{l.closedAt.slice(5, 10)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "income" && (
        <>
          <div className="pp-form">
            <input aria-label="Symbol" placeholder="Symbol" value={inc.symbol} onChange={(e) => setInc({ ...inc, symbol: e.target.value })} />
            <select aria-label="What sort of income" value={inc.kind} onChange={(e) => setInc({ ...inc, kind: e.target.value })}>
              <option value="dividend">Dividend</option><option value="staking">Staking</option><option value="interest">Interest</option>
            </select>
            <input type="number" aria-label="Amount in rupees" placeholder="Amount in rupees" value={inc.amount} onChange={(e) => setInc({ ...inc, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addIncome()} />
            <button onClick={addIncome} disabled={busy} className="act go"><Coins className="size-3.5" /> Add</button>
          </div>
          <div className="pp-rows">
            {(d?.income ?? []).slice(0, 12).map((x) => (
              <div key={x.id} className="pp-row">
                <span className="pp-side buy">{x.kind}</span>
                <span className="pp-rsym">{x.symbol}</span>
                <span className="pp-rnum bk-up">{rupees(x.amount)}</span>
                <span className="pp-rdate">{x.date.slice(5, 10)}</span>
                <button onClick={() => del(x.id, "income")} className="bk-x" aria-label="Remove" title="Remove"><Trash2 className="size-3.5" /></button>
              </div>
            ))}
            {d && !d.income.length && <p className="pp-dim">No dividends or staking income recorded yet.</p>}
          </div>
        </>
      )}

      {tab === "tax" && d && (
        <>
          <div className="pp-form">
            <select value={fy} onChange={(e) => { setFy(e.target.value); load(e.target.value); }} className="fld" aria-label="Tax year">
              {(d.years.length ? d.years : [d.report.fy]).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <button onClick={exportTax} disabled={!d.report.lots.length} className="act"><Download className="size-3.5" /> Export</button>
          </div>
          <div className="pp-metrics">
            <Metric k="Short term" v={rupees(d.report.shortTerm.pnl)} sub={`${d.report.shortTerm.count} lots`} tone={d.report.shortTerm.pnl < 0 ? "warn" : undefined} />
            <Metric k="Long term" v={rupees(d.report.longTerm.pnl)} sub={`${d.report.longTerm.count} lots`} tone={d.report.longTerm.pnl < 0 ? "warn" : undefined} />
            <Metric k="Income" v={rupees(d.report.income)} sub="dividends and staking" />
            <Metric k="Altogether" v={rupees(d.report.shortTerm.pnl + d.report.longTerm.pnl + d.report.income)} sub={d.report.fy} />
          </div>
          <p className="pp-dim">
            Matched first in, first out. Long term is over 12 months for shares and over 36 for the rest. Trades in
            dollars use today&apos;s rate, not the rate on the day. A rule of thumb, not tax advice, and it cannot see trades you have not logged.
          </p>
        </>
      )}
    </Box>
  );
}
