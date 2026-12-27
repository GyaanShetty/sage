"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Box } from "@/components/page";
import { Standby } from "@/components/standby";
import { START, type Account } from "@/core/school/practice";
import { charges } from "@/core/school/sums";
import { notifyDataChanged } from "@/lib/live";
import { useFeed } from "@/lib/feed";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { ask } from "@/lib/ask";

const signed = (n: number) => { const r = Math.round(n * 10) / 10; return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(1)}%`; };
const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "dn" : "");

/** Ten lakh that isn't there, spent at prices that are. */
export function Practice({ start }: { start: string | null }) {
  const f = useFeed<Account>("/api/school?view=account", { everyMs: 60_000, scopes: ["practice"] });
  const [side, setSide] = useState<"buy" | "sell">("buy"), [symbol, setSymbol] = useState(start ?? ""), [qty, setQty] = useState(""), [why, setWhy] = useState("");
  const [px, setPx] = useState<{ s: string; p: number | null } | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), [sureAgain, setSureAgain] = useState(false);
  const a = f.data, s = symbol.trim().toUpperCase();

  useEffect(() => {
    if (!s) { setPx(null); return; }
    let live = true;
    const t = setTimeout(() => ask<{ read: { price: number } }>(`/api/company?symbol=${encodeURIComponent(s)}`).then((x) => live && setPx({ s, p: x.read.price }), () => live && setPx({ s, p: null })), 350);
    return () => { live = false; clearTimeout(t); };
  }, [s]);

  const n = Number(qty) || 0, price = px?.s === s ? px.p : null, value = price ? price * n : 0, fee = useMemo(() => charges(side, value).total, [side, value]);
  const have = a?.spots.find((x) => x.symbol === s)?.qty ?? 0;
  const go = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setSaid(null);
    try {
      const r = await ask<{ price: number }>("/api/school", { action: "trade", side, symbol: s, qty: n, why });
      setSaid({ ok: true, text: `${side === "buy" ? "Bought" : "Sold"} ${n} ${s} at ${rupees(r.price, 2)}.` }); setQty(""); setWhy(""); sound.chime(); notifyDataChanged("practice");
    } catch (x) { setSaid({ ok: false, text: (x as Error).message }); sound.error(); } finally { setBusy(false); }
  };
  const again = async () => {
    setBusy(true);
    try { await ask("/api/school", { action: "again" }); setSureAgain(false); notifyDataChanged("practice"); } catch (x) { setSaid({ ok: false, text: (x as Error).message }); } finally { setBusy(false); }
  };

  if (!a) return <p className="waiting">{f.failed ? "The account couldn't be read." : <><i className="spin-b" /> Adding it up</>}</p>;
  const beat = a.niftyPct === null ? null : a.gainPct - a.niftyPct;
  return (
    <div className="pg-split">
      <div className="pg-stack">
        <div className="ms-acct">
          <div><b>{rupees(a.value)}</b><span>pretend money, real prices</span></div>
          <div><b className={tone(a.gain)}>{signed(a.gainPct)}</b><span>{rupees(a.gain)} since the start</span></div>
          <div><b className={a.niftyPct === null ? "" : tone(a.niftyPct)}>{a.niftyPct === null ? "none yet" : signed(a.niftyPct)}</b><span>{beat === null ? "the Nifty, from your first trade" : Math.abs(beat) < 0.05 ? "the Nifty did. You're level" : `the Nifty did. You're ${Math.abs(beat).toFixed(1)} points ${beat > 0 ? "ahead" : "behind"}`}</span></div>
          <div><b>{rupees(a.cash)}</b><span>not invested</span></div>
          <div><b>{rupees(a.charges)}</b><span>gone in charges, {a.trades} trade{a.trades === 1 ? "" : "s"}</span></div>
        </div>
        {a.spots.length > 0 ? (
          <Box title="Holding" n={rupees(a.invested)}>
            <ul className="ms-spots">
              {a.spots.map((x) => (
                <li key={x.symbol}>
                  <Link href={`/crowler?s=${encodeURIComponent(x.symbol)}`}>{x.symbol}</Link>
                  <span>{x.qty.toLocaleString("en-IN")} at {rupees(x.average, 2)}</span><span>{x.price === null ? "no price" : rupees(x.price, 2)}</span>
                  <b className={tone(x.gain)}>{signed(x.gainPct)}</b>
                  <button className="act" onClick={() => { setSide("sell"); setSymbol(x.symbol); setQty(String(x.qty)); setSaid(null); }}>Sell</button>
                  <p>{x.why}</p>
                </li>
              ))}
            </ul>
          </Box>
        ) : a.trades === 0 && <Standby sight="gyro" title={`${rupees(START)} to lose, none of it real`}>Buy something at today&apos;s price and say why. The charges are the ones you&apos;d pay. In three months, read your reasons back.</Standby>}
        {a.closed.length > 0 && (
          <Box title="Closed" n={`${a.closed.filter((c) => c.gain > 0).length} of ${a.closed.length} made money`}>
            <ul className="ms-spots">
              {a.closed.map((c) => (
                <li key={`${c.symbol}${c.at}`}>
                  <Link href={`/crowler?s=${encodeURIComponent(c.symbol)}`}>{c.symbol}</Link>
                  <span>{c.qty} for {c.days} day{c.days === 1 ? "" : "s"}</span><span>{rupees(c.gain)}</span><b className={tone(c.gain)}>{signed(c.gainPct)}</b><i />
                  <p>In: {c.why}<br />Out: {c.whyOut}</p>
                </li>
              ))}
            </ul>
          </Box>
        )}
      </div>
      <Box title="Trade" n="nothing real is bought">
        <form className="ms-trade" onSubmit={(e) => void go(e)}>
          <div className="pick" role="group" aria-label="Buy or sell">{(["buy", "sell"] as const).map((x) => <button key={x} type="button" aria-pressed={side === x} onClick={() => setSide(x)}>{x === "buy" ? "Buy" : "Sell"}</button>)}</div>
          <label>NSE symbol<input className="fld" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="INFY" required maxLength={25} autoCapitalize="characters" /></label>
          <label>Shares<input className="fld" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder={side === "sell" && have ? `up to ${have}` : "10"} required /></label>
          <label className="wide">Why<textarea className="fld" rows={3} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={400} required minLength={8} placeholder={side === "buy" ? "What has to be true for this to work, and what would prove you wrong?" : "What changed? Or is it just the price?"} /></label>
          <p className="ms-note wide">{!s ? "The last price is used, so it can differ from the live one by a few minutes." : px?.s !== s ? "Looking up the price." : price === null ? `No NSE price for ${s}.` : n ? `${rupees(price, 2)} each, ${rupees(value)} in all, and ${rupees(fee, 2)} in charges.` : `${rupees(price, 2)} each.`}</p>
          <button className="act go" disabled={busy || !price || !n || why.trim().length < 8}>{busy && <i className="spin-b" />}{side === "buy" ? "Buy" : "Sell"} {n || ""} {s}</button>
          {said && <p className={said.ok ? "ms-note" : "ms-err"} role="status">{said.text}</p>}
        </form>
        {a.trades > 0 && <p className="ms-again">{sureAgain
          ? <>Back to {rupees(START)} with nothing held? <button className="act" disabled={busy} onClick={() => void again()}>Start again</button><button className="act" onClick={() => setSureAgain(false)}>Keep going</button></>
          : <button className="act" onClick={() => setSureAgain(true)}>Start again</button>}</p>}
      </Box>
    </div>
  );
}
