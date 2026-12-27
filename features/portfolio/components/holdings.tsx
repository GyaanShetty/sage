"use client";

import { useState } from "react";
import { CandlestickChart, Gavel, Info, PencilLine, Trash2, X } from "lucide-react";
import { Box } from "@/components/page";
import { follow } from "@/features/markets/config";
import { priced, rupees } from "@/lib/money";
import { cn } from "@/lib/utils";

export interface Position {
  id: string; symbol: string; kind: "crypto" | "stock"; qty: number; avgCost: number; thesis?: string | null;
  currency: string; price: number | null; value: number | null; cost: number | null; pnl: number | null; pnlPct: number | null; change24h: number | null;
}
interface Insight { busy?: "thesis" | "explain"; verdict?: string; text?: string }

/** Ticker to the id the crypto feed knows it by. */
const COINS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", LINK: "chainlink", ADA: "cardano", DOT: "polkadot", MATIC: "matic-network",
  DOGE: "dogecoin", AVAX: "avalanche-2", XRP: "ripple", BNB: "binancecoin", LTC: "litecoin", ARB: "arbitrum", OP: "optimism",
};

export const fmt = (n: number | null, d = 2) => (n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const signed = (n: number | null, d = 1) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`);
const tone = (n: number | null) => (n == null || n === 0 ? undefined : n > 0 ? "bk-up" : "bk-dn");

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);

/** Every holding, what it did today, how much of the whole it is, and what can be asked about it. */
export function Holdings({ positions, total, onRemove, onThesis }: {
  positions: Position[]; total: number; onRemove: (id: string) => void; onThesis: (id: string, thesis: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const [said, setSaid] = useState<Record<string, Insight>>({});

  const swing = Math.max(1, ...positions.map((p) => Math.abs(p.change24h ?? 0)));
  const say = (id: string, i: Insight | null) => setSaid((s) => { const n = { ...s }; if (i) n[id] = i; else delete n[id]; return n; });

  const test = async (p: Position) => {
    say(p.id, { busy: "thesis" });
    const j = await post("/api/portfolio/thesis", { id: p.id });
    say(p.id, j?.ok ? { verdict: j.data.verdict, text: `${j.data.assessment}\n\n${j.data.question}` } : { text: j?.error ?? "That could not be reviewed just now." });
  };
  const explain = async (p: Position) => {
    say(p.id, { busy: "explain" });
    const j = await post("/api/market/explain", { symbol: p.symbol, context: p.thesis ?? undefined });
    say(p.id, { text: j?.ok ? j.data.explanation : "The model did not answer just now." });
  };
  const track = (p: Position) => {
    follow(p.kind === "crypto" ? "crypto" : "stocks", p.kind === "crypto" ? COINS[p.symbol.toUpperCase()] ?? p.symbol.toLowerCase() : p.symbol);
    setFollowed((s) => new Set(s).add(p.id));
  };

  return (
    <Box title="Holdings" n={`${positions.length} held`} className="bk-w8 bk-hold">
      <div className="bk-row bk-th" aria-hidden><span>Symbol</span><span>Held at</span><span>Now</span><span>Today</span><span>Worth</span><span>Gain</span><span /></div>
      {positions.map((p) => {
        const share = total > 0 && p.value != null ? (p.value / total) * 100 : 0;
        const s = said[p.id];
        return (
          <div key={p.id} className="bk-item">
            <div className="bk-row">
              <span className="bk-sym">{p.symbol.replace(/\.(NS|BO)$/, "")}<i>{p.kind}</i></span>
              <span>{priced(p.avgCost, p.currency)}<i>{fmt(p.qty, p.qty < 1 ? 4 : 2)} of them</i></span>
              <span>{priced(p.price, p.currency)}</span>
              <span className={cn("bk-swing", tone(p.change24h))}><u><i style={{ width: `${(Math.abs(p.change24h ?? 0) / swing) * 50}%` }} className={(p.change24h ?? 0) < 0 ? "dn" : "up"} /></u>{signed(p.change24h)}</span>
              <span>{p.value == null ? <em title={p.price == null ? "The price feed did not answer for this one" : "No exchange rate just now"}>{p.price == null ? "no price" : "no rate"}</em> : rupees(p.value)}<u className="bk-share" title={`${share.toFixed(0)}% of the total`}><i style={{ width: `${share}%` }} /></u></span>
              <span className={tone(p.pnl)}>{rupees(p.pnl)}<i>{signed(p.pnlPct)}</i></span>
              <span className="bk-do">
                <button onClick={() => track(p)} aria-pressed={followed.has(p.id)} title={followed.has(p.id) ? "Followed in Markets" : "Follow in Markets"} aria-label={`Follow ${p.symbol} in Markets`}><CandlestickChart aria-hidden /></button>
                <button onClick={() => void explain(p)} title="What is this?" aria-label={`Explain ${p.symbol}`}><Info aria-hidden /></button>
                <button onClick={() => void test(p)} disabled={!p.thesis} title={p.thesis ? "Argue with my reason" : "Write your reason first"} aria-label={`Test the reason for ${p.symbol}`}><Gavel aria-hidden /></button>
                <button onClick={() => { setEditing(p.id); setText(p.thesis ?? ""); }} title="Why I hold it" aria-label={`Write why you hold ${p.symbol}`}><PencilLine aria-hidden /></button>
                <button onClick={() => onRemove(p.id)} className="rm" title="Remove" aria-label={`Remove ${p.symbol}`}><Trash2 aria-hidden /></button>
              </span>
            </div>
            {editing === p.id ? (
              <form className="bk-why" onSubmit={(e) => { e.preventDefault(); setEditing(null); onThesis(p.id, text); }}>
                <input className="fld" value={text} onChange={(e) => setText(e.target.value)} placeholder="Why you hold it" autoFocus aria-label="Why you hold it" />
                <button className="act go">Save</button>
                <button type="button" className="act icon" onClick={() => setEditing(null)} aria-label="Never mind"><X aria-hidden /></button>
              </form>
            ) : p.thesis ? <p className="bk-thesis">{p.thesis}</p> : null}
            {s && (
              <div className="bk-said" role="status">
                {s.busy ? <span><i className="spin-b" /> {s.busy === "thesis" ? "Arguing with it" : "Reading up on it"}</span> : <>
                  {s.verdict && <b className={s.verdict === "broken" ? "bk-dn" : s.verdict === "holding" ? "bk-up" : undefined}>{s.verdict}</b>}
                  <span>{s.text}</span>
                  <button className="bk-x" onClick={() => say(p.id, null)} aria-label="Close"><X aria-hidden /></button>
                </>}
              </div>
            )}
          </div>
        );
      })}
    </Box>
  );
}
