"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Search, X } from "lucide-react";
import { sayBreadth, type Breadth, type Card, type Digest, type Headline, type Mover, type Overview, type Ticker } from "@/core/crowler";
import { Markdown } from "@/features/chat/components/markdown";
import { agoShort } from "@/lib/ago";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import "./crowler.css";

const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;
const tone = (n: number) => (n > 0 ? "up" : n < 0 ? "dn" : "");
const dayName = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

async function call<T>(url: string, body?: object): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined).then((x) => x.json()).catch(() => null);
  if (!r?.ok) throw new Error(r?.error ?? "No answer");
  return r.data as T;
}

/** One cell for every company that traded, so the size of a bad day can be
 *  seen rather than read. */
function Floor({ b }: { b: Breadth }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio);
      const ctx = el.getContext("2d");
      if (!ctx || !w) return;
      el.width = w * dpr; el.height = h * dpr; ctx.scale(dpr, dpr);
      const s = getComputedStyle(el);
      const ink = [s.getPropertyValue("--up"), s.getPropertyValue("--ink-4"), s.getPropertyValue("--down")];
      const n = b.up + b.flat + b.down;
      // The largest square cell that still fits all of them, filled in columns.
      let cell = Math.sqrt((w * h) / n);
      while (Math.floor(h / cell) * Math.floor(w / cell) < n) cell *= 0.995;
      const rows = Math.floor(h / cell), step = w / Math.ceil(n / rows);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = ink[i < b.up ? 0 : i < b.up + b.flat ? 1 : 2];
        ctx.fillRect(Math.floor(i / rows) * step, (i % rows) * cell, Math.max(1, step - 1.4), Math.max(1, cell - 1.4));
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [b]);
  return <canvas ref={ref} className="cw-floor" role="img" aria-label={`${b.up} up, ${b.flat} unchanged, ${b.down} down`} />;
}

function Movers({ title, list, on, open }: { title: string; list: Mover[]; on: string | null; open: (s: string) => void }) {
  const most = Math.max(1, ...list.map((m) => Math.abs(m.changePct)));
  return (
    <section className="cw-mv">
      <h2>{title}</h2>
      <ol>
        {list.map((m) => (
          <li key={m.symbol}>
            <button onClick={() => open(m.symbol)} aria-pressed={on === m.symbol}>
              <b>{m.symbol}{m.held && <em>held</em>}</b>
              <span className="cw-bar" aria-hidden><i className={tone(m.changePct)} style={{ width: `${(Math.abs(m.changePct) / most) * 100}%` }} /></span>
              <span className="n">{money(m.close)}</span>
              <span className={`n ${tone(m.changePct)}`}>{pct(m.changePct)}</span>
            </button>
          </li>
        ))}
      </ol>
      {!list.length && <p className="cw-note">None.</p>}
    </section>
  );
}

function News({ list }: { list: Headline[] }) {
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

function Company({ symbol, close }: { symbol: string; close: () => void }) {
  const router = useRouter();
  const [t, setT] = useState<Ticker | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setT(null); setErr("");
    call<Ticker>(`/api/crowler?symbol=${encodeURIComponent(symbol)}`).then((x) => live && setT(x), (e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [symbol]);
  return (
    <aside className="cw-co" aria-label={symbol}>
      <header><h2>{symbol}</h2><button onClick={close} aria-label="Close"><X size={16} aria-hidden /></button></header>
      {err ? <p className="cw-err" role="alert">{err}</p> : !t ? <p className="cw-note">Looking it up</p> : (
        <>
          {t.close === null ? <p className="cw-note">No NSE close on file for this one.</p> : (
            <p className="cw-px"><b>{money(t.close)}</b>{t.changePct !== null && <span className={tone(t.changePct)}>{pct(t.changePct)}</span>}</p>
          )}
          <dl>
            {t.open !== null && <div><dt>Opened at</dt><dd>{money(t.open)}</dd></div>}
            {t.date && <div><dt>Close of</dt><dd>{dayName(t.date)}</dd></div>}
            {t.sector && <div><dt>Sector</dt><dd>{t.sector}</dd></div>}
            <div><dt>You hold</dt><dd>{t.held ? `${t.held.toLocaleString("en-IN")} shares${t.close !== null ? `, ${money(Math.round(t.held * t.close))}` : ""}` : "None"}</dd></div>
          </dl>
          {t.news.length > 0 ? <News list={t.news} /> : <p className="cw-note">No headline has named it lately.</p>}
          <button className="cw-act" onClick={() => router.push(`/chat?ask=${encodeURIComponent(`What does ${symbol} (NSE) do, and what should I understand about it before forming a view?`)}`)}>Ask SAGE about it</button>
        </>
      )}
    </aside>
  );
}

function Research() {
  const [goal, setGoal] = useState("");
  const [horizon, setHorizon] = useState("long");
  const [risk, setRisk] = useState("medium");
  const [monthly, setMonthly] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [out, setOut] = useState<Digest | null>(null);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { setOut(await call<Digest>("/api/crowler", { action: "digest", goal, horizon, risk, monthly: Number(monthly) || null })); sound.chime(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const f = out?.framework;
  return (
    <section className="cw-rs">
      <h2>Research a plan</h2>
      <p className="cw-note">Say what the money is for. You get a common allocation model, today&apos;s market and the headlines behind it. It never names a stock to buy.</p>
      <form onSubmit={go}>
        <label className="wide">What it is for<input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={500} required minLength={3} placeholder="A master's abroad in four years" /></label>
        <label>How long<select value={horizon} onChange={(e) => setHorizon(e.target.value)}><option value="short">Under 3 years</option><option value="medium">3 to 7 years</option><option value="long">Over 7 years</option></select></label>
        <label>Risk<select value={risk} onChange={(e) => setRisk(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
        <label>Rupees a month<input value={monthly} onChange={(e) => setMonthly(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="5000" /></label>
        <button type="submit" disabled={busy || goal.trim().length < 3}>{busy ? "Reading" : "Write it up"}</button>
      </form>
      {err && <p className="cw-err" role="alert">{err}</p>}
      {out && f && (
        <div className="cw-out">
          <div className="cw-mix" role="img" aria-label={`${f.equity}% equity, ${f.debt}% debt, ${f.gold}% gold`}>
            {([["Equity", f.equity], ["Debt", f.debt], ["Gold", f.gold]] as const).filter(([, v]) => v > 0).map(([k, v]) => <div key={k} style={{ flexGrow: v }}><b>{v}%</b><span>{k}</span></div>)}
          </div>
          <div className="cw-md"><Markdown>{out.text}</Markdown></div>
          <p className="cw-note">{out.disclaimer}</p>
        </div>
      )}
    </section>
  );
}

function Learn() {
  const feed = useFeed<Card[]>("/api/crowler?view=learn");
  const [slug, setSlug] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [said, setSaid] = useState("");
  const list = feed.data ?? [];
  const card = list.find((c) => c.slug === slug) ?? list.find((c) => c.status !== "scheduled") ?? list[0];
  if (!card) return <section className="cw-ln"><h2>Learn the words</h2><p className="cw-note">{feed.loading ? "Loading" : "No cards came back."}</p></section>;
  const done = Object.keys(picks).length === card.quiz.length;
  const right = card.quiz.filter((q, i) => picks[i] === q.answer).length;
  const next = async () => {
    try {
      const r = await call<{ due: string | null }>("/api/crowler", { action: "grade", slug: card.slug, score: card.quiz.length ? (right / card.quiz.length) * 5 : 4 });
      setSaid(r.due ? `${card.title} comes back ${dayName(r.due.slice(0, 10))}.` : "");
    } catch { setSaid("The score was not saved."); }
    setPicks({}); setSlug(list[(list.indexOf(card) + 1) % list.length].slug);
  };
  return (
    <section className="cw-ln">
      <h2>Learn the words</h2>
      <div className="cw-tabs">
        {list.map((c) => <button key={c.slug} aria-pressed={c === card} onClick={() => { setSlug(c.slug); setPicks({}); sound.tick(); }}>{c.title}</button>)}
      </div>
      <div className="cw-md"><Markdown>{card.body}</Markdown></div>
      {card.quiz.map((q, i) => (
        <fieldset key={q.q}>
          <legend>{q.q}</legend>
          {q.options.map((o, j) => (
            <button key={o} disabled={picks[i] !== undefined} className={picks[i] === undefined ? "" : j === q.answer ? "yes" : picks[i] === j ? "no" : ""}
              onClick={() => { setPicks({ ...picks, [i]: j }); sound.tick(); }}>{o}</button>
          ))}
        </fieldset>
      ))}
      <div className="cw-next">
        <button disabled={!done} onClick={() => void next()}>{done && card.quiz.length ? `${right} of ${card.quiz.length}. Next card` : "Next card"}</button>
        {said && <span className="cw-note" role="status">{said}</span>}
      </div>
    </section>
  );
}

function Asleep({ status, retry }: { status: Overview["status"]; retry: () => void }) {
  return (
    <div className="cw cw-off">
      <h1>{status === "unset" ? "There is no crawler here" : "The crawler isn't answering"}</h1>
      <p className="cw-note">
        {status === "unset"
          ? "The live site runs its own, as part of the same Vercel project. A preview does not reach it, and it needs CRON_SECRET to be set. To use one running somewhere else, set CROWLER_URL to its address."
          : "SAGE asked and nobody was home. If it runs on this machine, start it from the project folder:"}
      </p>
      {status === "down" && <pre>{`cd services/crowler/core
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8787`}</pre>}
      <button className="cw-act" onClick={retry}>Try again</button>
    </div>
  );
}

export function CrowlerView() {
  const [turn, setTurn] = useState(0);
  const feed = useFeed<Overview>(`/api/crowler?limit=12${turn ? `&t=${turn}` : ""}`, { everyMs: 15 * 60_000 });
  const asked = useSearchParams().get("s")?.toUpperCase() ?? null;
  const [open, setOpen] = useState<string | null>(asked);
  // The Core can send you here for a second stock while this page is up.
  useEffect(() => { if (asked) setOpen(asked); }, [asked]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ symbol: string; close: number | null }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [from, setFrom] = useState("");
  const o = feed.data;

  useEffect(() => {
    const s = q.trim();
    if (!s) { setHits(null); return; }
    let live = true;
    const t = setTimeout(() => void call<{ symbol: string; close: number | null }[]>(`/api/crowler?q=${encodeURIComponent(s)}`).then((r) => live && setHits(r), () => live && setHits([])), 180);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  const refresh = async () => {
    setBusy(true); setSaid("");
    try {
      const r = await call<{ prices: number; date: string | null; news: number; errors: string[] }>("/api/crowler", { action: "refresh" });
      setSaid(r.errors.length ? `${r.errors.length === 1 ? "One source" : `${r.errors.length} sources`} did not answer. The rest is in.` : r.date ? `${r.prices.toLocaleString("en-IN")} closes and ${r.news} headlines.` : `${r.news} headlines. No closing prices were published.`);
      setTurn((t) => t + 1); sound.chime();
    } catch (e) { setSaid((e as Error).message); } finally { setBusy(false); }
  };
  const pick = (s: string) => { setOpen(s); setQ(""); setHits(null); sound.tick(); };
  const sources = useMemo(() => [...new Set(o?.news.map((n) => n.source) ?? [])], [o]);

  if (!o) return <div className="cw"><h1>{feed.loading ? "Asking the crawler" : "Stock Crowler could not be read"}</h1></div>;
  if (o.status === "down" || o.status === "unset") return <Asleep status={o.status} retry={() => setTurn((t) => t + 1)} />;
  const b = o.breadth;

  return (
    <div className="cw">
      <header className="cw-head">
        <div>
          <h1>{b ? sayBreadth(b).split(":")[0] : "Nothing collected yet"}</h1>
          <p>{b ? <><span className="up">{b.up.toLocaleString("en-IN")} up</span>, <span className="dn">{b.down.toLocaleString("en-IN")} down</span>, {b.flat} unmoved on the NSE{b.date ? `, ${dayName(b.date)}` : ""}. Measured from open to close.</> : "Refresh to fetch the last closing prices and today's headlines."}</p>
        </div>
        <div className="cw-tools">
          <div className="cw-find">
            <Search size={16} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a company" aria-label="Find a company by NSE symbol" onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) pick(hits[0].symbol); if (e.key === "Escape") setQ(""); }} />
            {hits && <ul>{hits.length ? hits.map((h) => <li key={h.symbol}><button onClick={() => pick(h.symbol)}><b>{h.symbol}</b>{h.close !== null && <span>{money(h.close)}</span>}</button></li>) : <li className="cw-note">No symbol contains that. Search by symbol, like INFY.</li>}</ul>}
          </div>
          <button className="cw-go" onClick={() => void refresh()} disabled={busy}><RefreshCw size={15} aria-hidden className={busy ? "spin" : ""} />{busy ? "Fetching" : "Refresh"}</button>
        </div>
      </header>
      {said && <p className="cw-note" role="status">{said}</p>}
      {b && <Floor b={b} />}

      <div className={`cw-main${open ? " with" : ""}`}>
        <div className="cw-lists">
          {o.mine.length > 0 && <Movers title="Yours" list={o.mine} on={open} open={pick} />}
          <Movers title="Rose most" list={o.gainers} on={open} open={pick} />
          <Movers title="Fell most" list={o.losers} on={open} open={pick} />
        </div>
        {open && <Company symbol={open} close={() => setOpen(null)} />}
      </div>

      {o.news.length > 0 && (
        <section className="cw-hl">
          <header><h2>Headlines</h2>
            <div className="cw-tabs">{["", ...sources].map((s) => <button key={s} aria-pressed={from === s} onClick={() => setFrom(s)}>{s ? s.replace(/ Markets$/, "") : "All"}</button>)}</div>
          </header>
          <News list={o.news.filter((n) => !from || n.source === from).slice(0, 18)} />
        </section>
      )}
      <div className="cw-two"><Research /><Learn /></div>
      <p className="cw-note cw-end">For learning and research. Not SEBI-registered investment advice, and it can&apos;t place a trade.</p>
    </div>
  );
}
