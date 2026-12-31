"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ListPlus, Pencil, Plus, Tv, X } from "lucide-react";
import { readJson, shareJson } from "@/lib/share";
import { asArray } from "@/lib/as-array";
import { useLive } from "@/lib/live";
import { Box, PageHead } from "@/components/page";
import { NumberTicker } from "@/components/number-ticker";
import { DEFAULTS, readConfig, writeConfig, type MarketConfig as Config } from "../config";
import { LiveTv } from "@/features/dashboard/components/live-tv";
import { SymbolDrawer } from "./symbol-drawer";
import { Correlation, Mood, Read, Sectors, Upcoming } from "./intel-panels";
import "@/features/dashboard/command.css";
import "./markets.css";

interface Quote { symbol: string; name: string; price: number; change: number; changePct: number; currency: string; spark: number[] }
interface Coin { symbol: string; name: string; price: number; change24h: number; spark: number[] }
interface Fx { pair: string; rate: number }
/** What the feed calls them, and what a person does. */
const SAID: Record<string, string> = {
  "^NSEI": "Nifty 50", "^BSESN": "Sensex", "^NSEBANK": "Bank Nifty", "^GSPC": "S&P 500", "^IXIC": "Nasdaq", "^DJI": "Dow Jones", "DX-Y.NYB": "Dollar index", "GC=F": "Gold",
};

const bare = (s: string) => s.replace(/\.(NS|BO)$/, "");
const money = (v: number, ccy: string) => {
  const s = v >= 1000 ? Math.round(v).toLocaleString(ccy === "INR" ? "en-IN" : "en-US") : v.toFixed(2);
  return ccy === "INR" ? `₹${s}` : ccy === "USD" ? `$${s}` : s;
};
const signed = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}%`;

/** A line with the ground under it filled, down to where the day opened. */
function Line({ data, up, fill = false }: { data: number[]; up: boolean; fill?: boolean }) {
  const clean = data.filter(Number.isFinite);
  if (clean.length < 2) return <svg viewBox="0 0 100 30" aria-hidden />;
  const min = Math.min(...clean), span = Math.max(...clean) - min || 1;
  const pts = clean.map((v, i) => `${((i / (clean.length - 1)) * 100).toFixed(2)},${(28 - ((v - min) / span) * 26).toFixed(2)}`);
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={up ? "up" : "dn"} aria-hidden>
      {fill && <polygon points={`0,30 ${pts.join(" ")} 100,30`} />}
      <polyline points={pts.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Editor({ label, hint, items, onChange }: { label: string; hint: string; items: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <form className="mkp-ed" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (v && !items.includes(v)) onChange([...items, v]); setDraft(""); }}>
      <label htmlFor={`mkp-${label}`}>{label}</label>
      {items.map((s) => (
        <span key={s}>{s}<button type="button" onClick={() => onChange(items.filter((x) => x !== s))} aria-label={`Remove ${s}`}><X aria-hidden /></button></span>
      ))}
      <input id={`mkp-${label}`} className="fld" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={hint} />
    </form>
  );
}

export function MarketsView() {
  const [cfg, setCfg] = useState<Config | null>(null);
  /** Yahoo's own symbol, not the trimmed one: "RELIANCE" is not a ticker anything can look up. */
  const [open, setOpen] = useState<string | null>(null);
  const [indices, setIndices] = useState<Quote[] | null>(null);
  const [stocks, setStocks] = useState<Quote[] | null>(null);
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [fx, setFx] = useState<Fx[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [tv, setTv] = useState(false);
  const [byMove, setByMove] = useState(false);
  const [held, setHeld] = useState<Set<string>>(new Set());

  useEffect(() => {
    const stored = readConfig();
    // The two-index list was the first default and was saved for everybody who
    // opened the page, so untouched copies of it are moved on.
    const first = JSON.stringify(stored.indices) === JSON.stringify(["^NSEI", "^BSESN"]);
    setCfg({
      indices: first || !stored.indices ? DEFAULTS.indices : stored.indices,
      stocks: stored.stocks ?? DEFAULTS.stocks,
      crypto: stored.crypto ?? DEFAULTS.crypto,
    });
  }, []);

  const save = (next: Config) => {
    setCfg(next);
    writeConfig(next);
  };

  const load = useCallback(async () => {
    if (!cfg) return;
    const quotes = (list: string[]) => list.length
      ? readJson(`/api/market/quotes?symbols=${encodeURIComponent(list.join(","))}`).then((j) => asArray<Quote>(j?.data)).catch(() => [])
      : Promise.resolve([]);
    await Promise.all([
      quotes(cfg.indices).then(setIndices),
      quotes(cfg.stocks).then(setStocks),
      shareJson<{ data?: unknown }>(`/api/markets?ids=${encodeURIComponent(cfg.crypto.join(","))}`).then((j) => setCoins(asArray<Coin>(j?.data))).catch(() => setCoins([])),
      readJson("/api/fx").then((j) => setFx(asArray<Fx>(j?.data))).catch(() => setFx([])),
    ]);
  }, [cfg]);
  useEffect(() => { void load(); }, [load]);
  useLive(load, { everyMs: 120_000 });

  const hold = async (symbol: string, kind: "crypto" | "stock") => {
    setHeld((s) => new Set(s).add(symbol));
    const ok = await fetch("/api/portfolio", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbol, kind, qty: 0, avgCost: 0 }),
    }).then((r) => r.ok).catch(() => false);
    if (!ok) setHeld((s) => { const n = new Set(s); n.delete(symbol); return n; });
    window.dispatchEvent(new CustomEvent("sage:toast", {
      detail: ok ? { title: `${bare(symbol)} added`, body: "Set how many and what you paid in Portfolio." } : { title: `${bare(symbol)} was not added`, body: "Portfolio did not answer. Try again." },
    }));
  };

  const rows = useMemo(() => {
    const all = [
      ...(stocks ?? []).map((q) => ({ key: q.symbol, sym: bare(q.symbol), name: q.name, price: money(q.price, q.currency), pct: q.changePct, spark: q.spark, kind: "stock" as const })),
      ...(coins ?? []).map((c) => ({ key: c.symbol, sym: c.symbol, name: c.name, price: money(c.price, "USD"), pct: c.change24h, spark: c.spark, kind: "crypto" as const })),
    ].filter((r) => Number.isFinite(r.pct));
    return byMove ? all.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)) : all;
  }, [stocks, coins, byMove]);
  const up = rows.filter((r) => r.pct > 0).length, down = rows.filter((r) => r.pct < 0).length;
  const reach = Math.max(1, ...rows.map((r) => Math.abs(r.pct)));

  const nifty = indices?.find((q) => q.symbol === "^NSEI") ?? indices?.[0];
  const spx = indices?.find((q) => q.symbol === "^GSPC");
  const title = !indices ? "Reading the tape"
    : nifty ? `${SAID[nifty.symbol] ?? nifty.name} ${nifty.changePct >= 0 ? "up" : "down"} ${Math.abs(nifty.changePct).toFixed(2)}%` : "No prices right now";

  return (
    <div className="pg mkp">
      <PageHead
        title={title}
        facts={[
          spx && spx !== nifty && `S&P 500 ${spx.changePct >= 0 ? "up" : "down"} ${Math.abs(spx.changePct).toFixed(2)}%`,
          rows.length > 0 && `${up} of your ${rows.length} are up`,
          indices?.length === 0 && "The price feed is not answering",
        ]}
      >
        <button className={`act${tv ? " on" : ""}`} aria-pressed={tv} onClick={() => setTv((v) => !v)}><Tv aria-hidden /> Live TV</button>
        <button className={`act${editing ? " on" : ""}`} aria-pressed={editing} onClick={() => setEditing((v) => !v)}>{editing ? <Check aria-hidden /> : <Pencil aria-hidden />} {editing ? "Done" : "Edit lists"}</button>
      </PageHead>

      {editing && cfg && (
        <Box title="What this page follows" n="Yahoo tickers and CoinGecko names">
          <Editor label="Indices" hint="^GSPC" items={cfg.indices} onChange={(v) => save({ ...cfg, indices: v })} />
          <Editor label="Stocks" hint="RELIANCE.NS, NVDA" items={cfg.stocks} onChange={(v) => save({ ...cfg, stocks: v })} />
          <Editor label="Crypto" hint="bitcoin" items={cfg.crypto} onChange={(v) => save({ ...cfg, crypto: v })} />
        </Box>
      )}

      <div className="mkp-tiles">
        {!indices && Array.from({ length: 8 }, (_, i) => <div key={i} className="mkp-tile wait" />)}
        {indices?.map((q) => (
          <button key={q.symbol} className="mkp-tile" onClick={() => setOpen(q.symbol)}>
            <span>{SAID[q.symbol] ?? q.name}</span>
            <b><NumberTicker value={q.price} format={(v) => money(v, q.symbol === "DX-Y.NYB" ? "" : q.currency)} /></b>
            <em className={q.changePct >= 0 ? "up" : "dn"}>{signed(q.changePct)}</em>
            <Line data={q.spark} up={q.changePct >= 0} fill />
          </button>
        ))}
      </div>

      {tv && <div className="mkp-tv"><LiveTv /></div>}

      <div className="mkp-main">
        <section className="pg-box mkp-watch">
          <div className="pg-box-h">
            <h2>Watching</h2>
            {rows.length > 0 && <div className="mkp-breadth" role="img" aria-label={`${up} up, ${down} down`}><i style={{ flex: up }} /><i style={{ flex: rows.length - up - down }} /><i style={{ flex: down }} /></div>}
            <div className="pick">
              <button aria-pressed={!byMove} onClick={() => setByMove(false)}>Your order</button>
              <button aria-pressed={byMove} onClick={() => setByMove(true)}>Biggest move</button>
            </div>
          </div>
          {!stocks && !coins && <p className="mkp-quiet"><Lines label="Getting prices" /></p>}
          {stocks && coins && !rows.length && <p className="mkp-quiet">No prices came back. They are tried again every two minutes.</p>}
          <div className="mkp-rows">
            {rows.map((r) => (
              <div key={r.kind + r.key} className="mkp-row">
                {r.kind === "stock"
                  ? <button className="mkp-sym" onClick={() => setOpen(r.key)}><b>{r.sym}</b><span>{r.name}</span></button>
                  : <div className="mkp-sym"><b>{r.sym}</b><span>{r.name}</span></div>}
                <Line data={r.spark} up={r.pct >= 0} />
                <span className="mkp-px">{r.price}</span>
                <span className="mkp-bar"><i className={r.pct >= 0 ? "up" : "dn"} style={{ width: `${(Math.abs(r.pct) / reach) * 50}%` }} /></span>
                <em className={r.pct >= 0 ? "up" : "dn"}>{signed(r.pct, 1)}</em>
                <button className="mkp-add" disabled={held.has(r.key)} onClick={() => void hold(r.key, r.kind)} aria-label={held.has(r.key) ? `${r.sym} is in Portfolio` : `Add ${r.sym} to Portfolio`} title={held.has(r.key) ? "In Portfolio" : "Add to Portfolio"}>
                  {held.has(r.key) ? <Check aria-hidden /> : <Plus aria-hidden />}
                </button>
              </div>
            ))}
          </div>
          {stocks && !cfg?.stocks.length && !cfg?.crypto.length && <button className="act" onClick={() => setEditing(true)}><ListPlus aria-hidden /> Add something to follow</button>}
        </section>

        <div className="pg-stack">
          <Mood />
          <Box title="Rupees for one">
            {!fx && <p className="mkp-quiet"><i className="spin-b" /></p>}
            {fx?.length === 0 && <p className="mkp-quiet">The currency feed is not answering.</p>}
            <div className="mkp-fx">{fx?.map((f) => <div key={f.pair}><span>{f.pair.split("/")[0]}</span><b>₹{f.rate.toFixed(2)}</b></div>)}</div>
          </Box>
        </div>
        <Sectors />
      </div>

      <div className="mkp-low">
        <Read symbols={cfg ? [...cfg.indices, ...cfg.stocks] : null} />
        <Upcoming />
        <Correlation symbols={cfg ? cfg.stocks : []} />
      </div>

      {open && <SymbolDrawer symbol={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
