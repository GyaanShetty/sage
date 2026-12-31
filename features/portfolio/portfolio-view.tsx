"use client";

import { SayBox } from "@/features/add/say-box";
import { useCallback, useMemo, useRef, useState } from "react";
import { Download, Plus, Send, Upload, X } from "lucide-react";
import { Donut, Histogram } from "@/components/instruments";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { asArray } from "@/lib/as-array";
import { rupees } from "@/lib/money";
import { currencyOf } from "@/core/portfolio/book";
import { useLive } from "@/lib/live";
import { useKept } from "@/lib/feed";
import { readJson } from "@/lib/share";
import "@/features/dashboard/command.css";
import "@/features/dashboard/wall.css";
import "./portfolio.css";
import { AlertsPanel } from "./components/alerts-panel";
import { AttributionPanel } from "./components/attribution-panel";
import { EquityPanel } from "./components/equity-panel";
import { Holdings, signed, type Position } from "./components/holdings";
import { Metric } from "./components/metric";
import { RiskPanel } from "./components/risk-panel";
import { ShadowPanel } from "./components/shadow-panel";
import { TradesPanel } from "./components/trades-panel";

interface Hit { symbol: string; name: string; exchange: string; kind: "crypto" | "stock" }
interface Totals { value: number; cost: number; pnl: number; pnlPct: number; unpriced: number }
interface NewsLink { symbol: string; title: string; link: string; source: string }

const EMPTY = { symbol: "", kind: "crypto", qty: "", avgCost: "", thesis: "" };
const json = (body: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/**
 * What is owned and how it is doing.
 *
 * Spending used to be on this page too, in a second copy of the budget. It all
 * lives in Budget now, and this page is only about what is held.
 */
export function PortfolioView() {
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [news, setNews] = useState<NewsLink[]>([]);
  const [values, setValues] = useState<number[]>([]);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // Goes up when a trade is logged, so what is worked out from trades is read again.
  const [traded, setTraded] = useState(0);

  const show = useCallback((j: { data?: { positions?: Position[]; totals?: Totals } } | null) => {
    const held = asArray<Position>(j?.data?.positions);
    setPositions(held);
    setTotals(j?.data?.totals ?? null);
    return held;
  }, []);
  useKept("/api/portfolio", show);
  const load = useCallback(async () => {
    const j = await readJson("/api/portfolio").catch(() => null);
    const held = show(j);
    if (!held.length) return;
    readJson("/api/portfolio/news").then((n) => setNews(asArray(n?.data))).catch(() => {});
    readJson("/api/portfolio/history").then((h) => setValues(asArray<{ value: number }>(h?.data?.series).map((s) => s.value))).catch(() => {});
  }, [show]);
  useLive(load, { everyMs: 60_000 });

  const add = async (form: typeof EMPTY) => {
    setAdding(false);
    await fetch("/api/portfolio", json({ ...form, symbol: form.symbol.trim(), qty: Number(form.qty), avgCost: Number(form.avgCost), thesis: form.thesis || undefined })).catch(() => null);
    void load();
  };
  const remove = async (id: string) => {
    setPositions((p) => p?.filter((x) => x.id !== id) ?? p);
    await fetch(`/api/portfolio?id=${id}`, { method: "DELETE" }).catch(() => null);
    void load();
  };
  const thesis = async (id: string, text: string) => {
    setPositions((p) => p?.map((x) => (x.id === id ? { ...x, thesis: text } : x)) ?? p);
    await fetch("/api/portfolio", json({ id, thesis: text })).catch(() => null);
  };

  const exportCsv = () => {
    const rows = [["symbol", "kind", "qty", "avgCost", "thesis"], ...(positions ?? []).map((p) => [p.symbol, p.kind, String(p.qty), String(p.avgCost), (p.thesis ?? "").replace(/,/g, ";")])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `sage-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };
  const importCsv = async (f: File) => {
    setImporting(true); setNote(null);
    const csv = await f.text().catch(() => null);
    const j = csv === null ? null : await fetch("/api/portfolio/import", json({ csv })).then((r) => r.json()).catch(() => null);
    setNote(j?.ok ? `${j.data.added} added, ${j.data.merged} merged into what you had` : j?.error ?? "That file could not be read. It needs the columns symbol, kind, qty and avgCost.");
    setImporting(false);
    if (file.current) file.current.value = "";
    void load();
  };

  const priced = useMemo(() => (positions ?? []).filter((p) => (p.value ?? 0) > 0), [positions]);
  const before = priced.reduce((a, p) => a + (p.value ?? 0) / (1 + (p.change24h ?? 0) / 100), 0);
  const today = before > 0 ? (totals?.value ?? 0) - before : 0;
  // A day that did not price is skipped, not read as having lost everything.
  const daily = values.flatMap((v, i) => (i > 0 && values[i - 1] > 0 && v > 0 ? [((v - values[i - 1]) / values[i - 1]) * 100] : []));
  const none = positions?.length === 0;

  const doing = <>
    <button className="act" onClick={() => file.current?.click()} disabled={importing}>{importing ? <i className="spin-b" /> : <Upload aria-hidden />} Import a file</button>
    <button className="act go" onClick={() => setAdding((x) => !x)} aria-expanded={adding}>{adding ? <X aria-hidden /> : <Plus aria-hidden />} {adding ? "Never mind" : "Add a holding"}</button>
  </>;

  return (
    <div className="pg">
      <PageHead
        title={positions === null ? "Counting it up" : none ? "Nothing held yet" : priced.length ? rupees(totals?.value) : "No prices just now"}
        facts={!none && totals && priced.length ? [
          `${totals.pnl >= 0 ? "Up" : "Down"} ${rupees(Math.abs(totals.pnl))} (${signed(totals.pnlPct)}) on ${rupees(totals.cost)} put in`,
          before > 0 && `${today >= 0 ? "Up" : "Down"} ${rupees(Math.abs(today))} today`,
        ] : []}
      >
        {!none && <><button className="act" onClick={exportCsv} disabled={!positions}><Download aria-hidden /> Export</button>{doing}</>}
      </PageHead>
      <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); }} />
      {note && <p className="bk-note" role="status">{note}</p>}
      {adding && <AddHolding onAdd={add} />}

      {none && !adding && (
        <Standby sight="plotter" title="Add what you own" actions={doing}>
          Shares and coins, with what you paid. From then on it is priced every minute, measured against the index, and the news about it is pulled out for you.
        </Standby>
      )}

      {!!positions?.length && (
        <div className="bk-cols">
          <Holdings positions={positions} total={totals?.value ?? 0} onRemove={(id) => void remove(id)} onThesis={(id, t) => void thesis(id, t)} />
          <Box title="Split" n={`${priced.length} priced`} className="bk-w4">
            {priced.length ? <Donut size={128} slices={priced.map((p) => ({ label: p.symbol.replace(/\.(NS|BO)$/, ""), value: p.value ?? 0 }))} /> : <p className="pp-dim">No prices yet. They load with the market.</p>}
          </Box>

          <EquityPanel />
          <Box title="Good days and bad" n={daily.length ? `${daily.length} days` : null} className="bk-w4">
            {daily.length < 2 ? <p className="pp-dim">Two days of values are needed before this says anything.</p> : <>
              <Histogram values={daily} height={150} />
              <div className="pp-metrics"><Metric k="Best day" v={signed(Math.max(...daily), 2)} tone="up" /><Metric k="Worst day" v={signed(Math.min(...daily), 2)} tone="down" /></div>
            </>}
          </Box>

          <AttributionPanel reloadKey={traded} />
          <Mentor />
          <RiskPanel reloadKey={traded} />
          <TradesPanel onChange={() => setTraded((k) => k + 1)} />
          <ShadowPanel />
          <AlertsPanel />

          {news.length > 0 && (
            <Box title="News about what you hold" n={String(news.length)} className="bk-w12">
              <div className="bk-news">
                {news.map((n) => <a key={n.link} href={n.link} target="_blank" rel="noreferrer"><b>{n.symbol.replace(/\.(NS|BO)$/, "")}</b><span>{n.title}</span><i>{n.source}</i></a>)}
              </div>
            </Box>
          )}
        </div>
      )}
    </div>
  );
}

function AddHolding({ onAdd }: { onAdd: (f: typeof EMPTY) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const look = (v: string) => {
    setForm((f) => ({ ...f, symbol: v }));
    if (timer.current) clearTimeout(timer.current);
    if (!v.trim()) { setHits([]); setSearching(false); return; }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const j = await readJson(`/api/market/search?q=${encodeURIComponent(v.trim())}`).catch(() => null);
      setHits(asArray(j?.data));
      setSearching(false);
    }, 250);
  };

  return (
    <div className="pg-box">
    <SayBox form="holding" place="10 Reliance at 2,900 each, or a photo of the contract note" onFill={([i]) => { const v = Object.fromEntries(Object.entries(i.values).map(([k, x]) => [k, String(x)])); setForm((was) => ({ ...was, ...v })); if (v.symbol) look(v.symbol); }} />
    <form className="bk-add" onSubmit={(e) => { e.preventDefault(); if (form.symbol.trim() && Number(form.qty) > 0) onAdd(form); }}>
      <div className="bk-find">
        <input className="fld" value={form.symbol} onChange={(e) => look(e.target.value)} placeholder="Company, ticker or coin" autoComplete="off" autoFocus aria-label="Symbol" />
        {searching && <i className="spin-b" />}
        {hits.length > 0 && <div className="bk-hits">{hits.map((h) => (
          <button key={h.symbol} type="button" onClick={() => { setForm((f) => ({ ...f, symbol: h.symbol, kind: h.kind })); setHits([]); }}><b>{h.symbol}</b><span>{h.name}</span><i>{h.kind === "crypto" ? "crypto" : h.exchange || "stock"}</i></button>
        ))}</div>}
      </div>
      <select className="fld" value={form.kind} onChange={set("kind")} aria-label="Kind"><option value="crypto">Crypto</option><option value="stock">Stock</option></select>
      <input className="fld" value={form.qty} onChange={set("qty")} placeholder="How many" inputMode="decimal" aria-label="How many" />
      <input className="fld" value={form.avgCost} onChange={set("avgCost")} placeholder={!form.symbol.trim() ? "Paid for each" : `${currencyOf(form.symbol.trim(), form.kind as "crypto" | "stock") === "INR" ? "Rupees" : "Dollars"} for each`} inputMode="decimal" aria-label="Paid for each" />
      <input className="fld bk-grow" value={form.thesis} onChange={set("thesis")} placeholder="Why you hold it, if you like" aria-label="Why you hold it" />
      <button className="act go" disabled={!form.symbol.trim() || !(Number(form.qty) > 0)}><Plus aria-hidden /> Add it</button>
    </form>
    </div>
  );
}

/** A question about the money, answered from what is held and what was spent. */
function Mentor() {
  const [q, setQ] = useState("");
  const [a, setA] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async (question: string) => {
    setBusy(true); setA(null);
    const j = await fetch("/api/finance/mentor", json({ question })).then((r) => r.json()).catch(() => null);
    setA(j?.data?.answer ?? "There was no answer just now.");
    setBusy(false);
  };
  return (
    <Box title="Ask about your money" className="bk-w4">
      <form className="bk-ask" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void ask(q); }}>
        <input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Am I too heavy in one thing?" aria-label="Your question" />
        <button className="act icon go" disabled={busy || !q.trim()} aria-label="Ask">{busy ? <i className="spin-b" /> : <Send aria-hidden />}</button>
      </form>
      {a ? <p className="bk-answer">{a}</p> : <button className="act" disabled={busy} onClick={() => void ask("Give me my monthly financial read")}>{busy ? "Thinking it over" : "Give me this month in short"}</button>}
    </Box>
  );
}
