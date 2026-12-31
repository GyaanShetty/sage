"use client";

import { Lines as Waiting } from "@/components/skeleton";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowUpRight, Eye, EyeOff, GraduationCap, Plus, Sparkles, X } from "lucide-react";
import { Candles, Lines } from "@/components/candles";
import type { Headline, Ticker } from "@/core/crowler";
import type { Candle, Reading } from "@/core/stocks/read";
import { agoShort } from "@/lib/ago";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { AtPrice } from "./at-price";
import { call, money, pct, tone } from "./say";

interface File { symbol: string; name: string; candles: Candle[]; read: Reading }
interface Versus { lines: { symbol: string; points: { t: number; v: number }[] }[]; read: ({ symbol: string } & Partial<Reading>)[] }

const RANGES = [["3 months", 63], ["6 months", 126], ["1 year", 250], ["5 years", 5000]] as const;
const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const Lesson = ({ id, children }: { id: string; children: string }) => <Link href={`/learn?l=${id}`} title="Open the lesson">{children}</Link>;

export function News({ list }: { list: Headline[] }) {
  return (
    <ul className="cw-news">
      {list.map((n) => (
        <li key={n.url}>
          <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
          <span>{n.source.replace(/ Markets$/, "")}{n.at ? `, ${agoShort(n.at, Date.now())}` : ""}</span>
        </li>
      ))}
    </ul>
  );
}

/** Everything about one company that can be worked out from its price, with the lesson behind each figure. */
export function Company({ symbol, against, watched, open, close }: { symbol: string; against?: string; watched: boolean; open: (s: string) => void; close: () => void }) {
  const [f, setF] = useState<File | null>(null), [t, setT] = useState<Ticker | null>(null), [err, setErr] = useState("");
  const [range, setRange] = useState(1);
  const [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    call<File>(`/api/company?symbol=${encodeURIComponent(symbol)}`).then((x) => live && setF(x), (e: Error) => live && setErr(e.message));
    call<Ticker>(`/api/crowler?symbol=${encodeURIComponent(symbol)}`).then((x) => live && setT(x), () => {});
    return () => { live = false; };
  }, [symbol]);

  const shown = useMemo(() => f?.candles.slice(-RANGES[range][1]) ?? [], [f, range]);
  const r = f?.read;
  const watch = async (on: boolean) => {
    setBusy(true);
    try { await call("/api/company", { symbol, on, why: why ?? "" }); setWhy(null); notifyDataChanged("stocks"); sound.chime(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <section className="pg-box cw-co" aria-label={symbol}>
      <header>
        <h2>{symbol}{f && f.name !== symbol && <span>{f.name}</span>}</h2>
        {r && <p className="cw-px"><b>{money(r.price)}</b>{r.day !== null && <span className={tone(r.day)}>{pct(r.day)}</span>}</p>}
        <div className="cw-do">
          {watched
            ? <button className="act on" disabled={busy} onClick={() => void watch(false)}><EyeOff aria-hidden /> Stop watching</button>
            : <button className="act go" aria-expanded={why !== null} onClick={() => setWhy(why === null ? "" : null)}><Eye aria-hidden /> Watch</button>}
          <Link className="act" href={`/learn?tab=practice&s=${encodeURIComponent(symbol)}`}><GraduationCap aria-hidden /> Practise with it</Link>
          <Link className="act" href={`/chat?ask=${encodeURIComponent(`What does ${symbol} (NSE) do, and what should I understand about it before forming a view?`)}`}><Sparkles aria-hidden /> Ask</Link>
          <button className="act icon" onClick={close} aria-label={`Close ${symbol}`}><X aria-hidden /></button>
        </div>
      </header>

      {why !== null && !watched && (
        <form className="cw-why" onSubmit={(e) => { e.preventDefault(); void watch(true); }}>
          <input className="fld" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} autoFocus placeholder="Why this one? You'll want to know in six months" aria-label="Why you're watching it" />
          <button className="act go" disabled={busy}>Watch {symbol}</button>
        </form>
      )}
      {err && <p className="cw-err" role="alert">{err}</p>}

      {!f || !r ? !err && <p className="waiting"><Waiting label="Five years of prices on the way" /></p> : (
        <>
          <div className="cw-body">
            <div>
              <div className="cw-pick">
                <div className="pick" role="group" aria-label="How far back">{RANGES.map(([label], i) => <button key={label} aria-pressed={range === i} onClick={() => { setRange(i); sound.tick(); }}>{label}</button>)}</div>
              </div>
              <Candles candles={shown} whole={f.candles} means={range === 3 ? [200] : range ? [20, 50, 200] : [20, 50]} volume height={330} label={`${symbol}, last ${RANGES[range][0]}. ${pct((shown[shown.length - 1].c / shown[0].c - 1) * 100, 1)} over that time.`} />
            </div>
            <div className="pg-stack">
              <div>
                <p className="cw-note">Where it is between the year&apos;s low and high</p>
                <span className="cw-span" aria-hidden><i style={{ left: `calc(${r.place * 100}% - 1px)` }} /></span>
                <p className="cw-ends"><span>{money(r.low)}</span><span>{Math.round(r.place * 100)}% of the way up</span><span>{money(r.high)}</span></p>
              </div>
              <AtPrice symbol={symbol} price={r.price} />
              <dl className="cw-rows">
                {r.over200 !== null && <div><dt><Lesson id="averages">200-day average</Lesson></dt><dd className={tone(r.over200)}>{Math.abs(r.over200).toFixed(1)}% {r.over200 >= 0 ? "above it" : "below it"}</dd></div>}
                {r.swing !== null && <div><dt><Lesson id="drawdown">A usual year&apos;s swing</Lesson></dt><dd>± {r.swing.toFixed(0)}%</dd></div>}
                {r.beta && <div><dt><Lesson id="beta">Beta, against the Nifty</Lesson></dt><dd>{r.beta.beta.toFixed(2)}<small>{Math.round(r.beta.link ** 2 * 100)}% of its moves are the market&apos;s</small></dd></div>}
                {r.fall && <div><dt><Lesson id="drawdown">Worst fall in five years</Lesson></dt><dd className="dn">{pct(r.fall.pct, 0)}<small>{day(r.fall.peak)} to {day(r.fall.trough)}, {r.fall.back ? `made back by ${day(r.fall.back)}` : "not made back"}</small></dd></div>}
                {r.traded !== null && <div><dt><Lesson id="volume">Traded on a middling day</Lesson></dt><dd>{r.traded >= 1e7 ? `₹${Math.round(r.traded / 1e7).toLocaleString("en-IN")} crore` : rupees(r.traded)}</dd></div>}
                {t?.sector && <div><dt>Sector</dt><dd>{t.sector}</dd></div>}
                <div><dt>You hold</dt><dd>{t?.held ? `${t.held.toLocaleString("en-IN")} shares, ${rupees(t.held * r.price)}` : "None"}</dd></div>
              </dl>
              <a className="act" href={`https://www.screener.in/company/${encodeURIComponent(symbol)}/`} target="_blank" rel="noreferrer">Its results and ratios <ArrowUpRight aria-hidden /></a>
            </div>
          </div>
          <div className="cw-ret">{r.returns.map((x) => <div key={x.label}><b className={tone(x.pct)}>{pct(x.pct, 1)}</b><span>{x.label}{x.yearly && x.label !== "1 year" ? ", a year" : ""}</span></div>)}</div>
          <Against symbol={symbol} first={against} open={open} />
          {t && t.news.length > 0 && <News list={t.news.slice(0, 5)} />}
        </>
      )}
    </section>
  );
}

/** Up to three others and the Nifty, all started at 100 on the same day. */
function Against({ symbol, first, open }: { symbol: string; first?: string; open: (s: string) => void }) {
  const [others, setOthers] = useState<string[]>(first && first !== symbol ? [first] : []), [typed, setTyped] = useState(""), [range, setRange] = useState("1y");
  const [v, setV] = useState<Versus | null>(null), [err, setErr] = useState("");
  const key = [symbol, ...others].join(",");
  useEffect(() => {
    let live = true;
    call<Versus>(`/api/company?against=${encodeURIComponent(key)}&range=${range}`).then((x) => { if (!live) return; setV(x); const gone = others.filter((o) => !x.lines.some((l) => l.symbol === o)); setErr(gone.length ? `No history for ${gone.join(", ")}.` : ""); }, (e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [key, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (e: FormEvent) => {
    e.preventDefault();
    const s = typed.trim().toUpperCase();
    if (s && s !== symbol && !others.includes(s) && others.length < 3) { setOthers([...others, s]); sound.tick(); }
    setTyped("");
  };
  return (
    <div>
      <form className="cw-vs" onSubmit={add}>
        <span className="cw-note">Set against</span>
        {others.map((o) => <button key={o} type="button" className="act" onClick={() => setOthers(others.filter((x) => x !== o))} aria-label={`Take ${o} off`}>{o} <X aria-hidden /></button>)}
        {others.length < 3 && <><input className="fld" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Another symbol" aria-label="Another NSE symbol to compare" /><button className="act icon" aria-label="Add it" disabled={!typed.trim()}><Plus aria-hidden /></button></>}
        <div className="pick" role="group" aria-label="Over how long">{[["6mo", "6 months"], ["1y", "1 year"], ["5y", "5 years"]].map(([k, l]) => <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)}>{l}</button>)}</div>
      </form>
      {err && <p className="cw-err" role="alert">{err}</p>}
      {v && v.lines.length > 1 && <Lines height={190} label={v.lines.map((l) => `${l.symbol} ${pct(l.points[l.points.length - 1].v - 100, 0)}`).join(", ")} sets={v.lines.map((l) => ({ name: l.symbol, v: l.points.map((p) => p.v) }))} say={(n) => pct(n - 100, 0)} />}
      {others.length > 0 && <div className="cw-do">{others.map((o) => <button key={o} className="act" onClick={() => open(o)}>Open {o}</button>)}</div>}
    </div>
  );
}
