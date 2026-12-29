"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Big, Scenery, Shot, Stat } from "@/components/kit";
import { Box, PageHead } from "@/components/page";
import { PLATES, plateSrc } from "@/components/plates";
import { Standby } from "@/components/standby";
import { sayBreadth, type Digest, type Mover, type Overview } from "@/core/crowler";
import { Markdown } from "@/features/chat/components/markdown";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { Company, News } from "./company";
import { Watching } from "./watching";
import { Skyline, type Row } from "./skyline";
import { Spread } from "./spread";
import type { Watched } from "@/core/stocks/watch";
import { agoSaid } from "@/lib/ago";
import { call, dayName, money, pct, tone } from "./say";
import "./crowler.css";

function Movers({ title, list, on, open }: { title: string; list: Mover[]; on: string | null; open: (s: string) => void }) {
  const most = Math.max(1, ...list.map((m) => Math.abs(m.changePct)));
  return (
    <Box title={title} n="open to close" className="k-card cw-mv">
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
    </Box>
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
    <section className="k-card cw-rs">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <figure><img src={plateSrc("curb")} alt={PLATES.curb.alt} loading="lazy" /><figcaption className="k-credit">{PLATES.curb.credit}</figcaption></figure>
      <div>
      <header className="k-h"><h2>Research a plan</h2><span>never names a stock to buy</span></header>
      <p className="cw-note">Say what the money is for. You get a common allocation model, today&apos;s market and the headlines behind it.</p>
      <form onSubmit={go}>
        <label className="wide">What it is for<input className="fld" value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={500} required minLength={3} placeholder="A master's abroad in four years" /></label>
        <label>How long<select className="fld" value={horizon} onChange={(e) => setHorizon(e.target.value)}><option value="short">Under 3 years</option><option value="medium">3 to 7 years</option><option value="long">Over 7 years</option></select></label>
        <label>Risk<select className="fld" value={risk} onChange={(e) => setRisk(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
        <label>Rupees a month<input className="fld" value={monthly} onChange={(e) => setMonthly(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="5000" /></label>
        <button className="act go" type="submit" disabled={busy || goal.trim().length < 3}>{busy && <i className="spin-b" />}{busy ? "Reading" : "Write it up"}</button>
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
      </div>
    </section>
  );
}

function Asleep({ status, retry }: { status: Overview["status"]; retry: () => void }) {
  return (
    <div className="pg cw">
      <PageHead title={status === "unset" ? "There is no crawler here" : "The crawler isn't answering"} />
      <Standby title={status === "unset" ? "The live site runs its own" : "SAGE asked and nobody was home"} actions={<button className="act go" onClick={retry}><RefreshCw aria-hidden /> Try again</button>}>
        {status === "unset"
          ? "It is part of the same Vercel project and needs CRON_SECRET to be set. A preview does not reach it. To use one running somewhere else, set CROWLER_URL to its address."
          : "If it runs on this machine, start it from the project folder with the commands below."}
      </Standby>
      {status === "down" && <pre className="cw-pre">{`cd services/crowler/core
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8787`}</pre>}
    </div>
  );
}

export function CrowlerView() {
  const [turn, setTurn] = useState(0);
  const feed = useFeed<Overview>(`/api/crowler?limit=12${turn ? `&t=${turn}` : ""}`, { everyMs: 15 * 60_000 });
  const at = useSearchParams(), asked = at.get("s")?.toUpperCase() ?? null, against = at.get("vs")?.toUpperCase();
  const [open, setOpen] = useState<string | null>(asked);
  // The Core can send you here for a second stock while this page is up.
  useEffect(() => { if (asked) setOpen(asked); }, [asked]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ symbol: string; close: number | null }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [from, setFrom] = useState("");
  const [shut, setShut] = useState(false);
  const o = feed.data;
  const floor = useFeed<{ date: string | null; rows: Row[] }>(o?.breadth ? `/api/crowler?view=market${turn ? `&t=${turn}` : ""}` : null, { everyMs: 60 * 60_000 });
  const eyes = useFeed<Watched[]>("/api/company", { everyMs: 5 * 60_000, scopes: ["stocks"] });
  const watched = useMemo(() => new Set(eyes.data?.map((w) => w.symbol) ?? []), [eyes.data]);
  const mine = useMemo(() => new Set(o?.mine.map((m) => m.symbol) ?? []), [o]);
  const file = useRef<HTMLDivElement>(null);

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
  const pick = (s: string) => {
    setOpen(s); setShut(false); setQ(""); setHits(null); sound.tick();
    // The file opens under the city, which on a small screen is out of sight.
    requestAnimationFrame(() => file.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  };
  const sources = useMemo(() => [...new Set(o?.news.map((n) => n.source) ?? [])], [o]);

  if (!o) return (
    <div className="pg cw">
      <PageHead title={feed.loading ? "Asking the crawler" : "Stocks could not be read"} />
      <Standby title={feed.loading ? "One moment" : "It did not answer"}>{feed.loading ? "The last close for every company on the NSE." : "This page tries again by itself."}</Standby>
    </div>
  );
  if (o.status === "down" || o.status === "unset") return <Asleep status={o.status} retry={() => setTurn((t) => t + 1)} />;
  const b = o.breadth;
  const fetching = <>{busy ? <i className="spin-b" /> : <RefreshCw aria-hidden />} {busy ? "Fetching" : "Refresh"}</>;
  const share = (n: number) => `${((n / Math.max(1, b?.total ?? 1)) * 100).toFixed(1)}% of them`;
  // Something is always on the chart: what you hold, or what the most money went through.
  const shown = open ?? (shut ? null : o.mine[0]?.symbol ?? floor.data?.rows[0]?.[0] ?? null);
  const traded = floor.data?.rows.reduce((a, r) => a + r[3], 0) ?? null;
  const loud = [o.gainers[0], o.losers[0]].filter(Boolean);

  return (
    <div className="k-page cw">
      <Scenery plate="mumbai" className="cw-top">
        <div className="cw-tools">
          <div className="cw-find">
            <Search aria-hidden />
            <input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a company" aria-label="Find a company by NSE symbol" onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) pick(hits[0].symbol); if (e.key === "Escape") setQ(""); }} />
            {hits && <ul>{hits.length ? hits.map((h) => <li key={h.symbol}><button onClick={() => pick(h.symbol)}><b>{h.symbol}</b>{h.close !== null && <span>{money(h.close)}</span>}</button></li>) : <li className="cw-note">No symbol contains that. Search by symbol, like INFY.</li>}</ul>}
          </div>
          <button className="act go" onClick={() => void refresh()} disabled={busy}>{fetching}</button>
          <span className="k-note" role="status">{said || (b?.date ? `Close of ${dayName(b.date)}` : "")}</span>
        </div>
        <div className="cw-say">
          <div>
            <h1 className="k-h1">{b ? sayBreadth(b).split(":")[0] : "Nothing collected yet"}</h1>
            {b && <p className="k-sub">{b.up.toLocaleString("en-IN")} of {b.total.toLocaleString("en-IN")} companies on the NSE closed higher than they opened.</p>}
          </div>
          <div className="k-float">
            {loud.map((m) => <button key={m.symbol} className="k-pane" onClick={() => pick(m.symbol)}><span className="k-note">{m.changePct > 0 ? "Rose most" : "Fell most"}, {m.symbol}</span><span className={tone(m.changePct)}><Big v={Math.abs(m.changePct).toFixed(1)} unit="%" /></span></button>)}
          </div>
        </div>
      </Scenery>

      {b ? (
        <div className="k-stats">
          <Stat label="Rose" v={b.up.toLocaleString("en-IN")} note={share(b.up)}><span className="k-bar"><i style={{ width: `${(b.up / b.total) * 100}%`, background: "var(--up)" }} /></span></Stat>
          <Stat label="Fell" v={b.down.toLocaleString("en-IN")} note={share(b.down)}><span className="k-bar"><i style={{ width: `${(b.down / b.total) * 100}%`, background: "var(--down)" }} /></span></Stat>
          <Stat label="Average move" v={`${b.avg > 0 ? "+" : b.avg < 0 ? "−" : ""}${Math.abs(b.avg).toFixed(2)}`} unit="%" note="open to close, every company alike" />
          <Stat label="Money traded" v={traded === null ? null : Math.round(traded / 1e7).toLocaleString("en-IN")} unit="crore" note="rupees, the whole exchange" />
        </div>
      ) : (
        <Standby title="No prices in yet" actions={<button className="act go" onClick={() => void refresh()} disabled={busy}>{fetching}</button>}>
          Refresh fetches the last close for every company on the NSE and today&apos;s headlines. It takes about half a minute.
        </Standby>
      )}

      <div ref={file} className="cw-file">{shown && <Company key={`${shown}|${shown === asked ? against ?? "" : ""}`} symbol={shown} against={shown === asked ? against : undefined} watched={watched.has(shown)} open={pick} close={() => { setOpen(null); setShut(true); }} />}</div>

      {b && (
        <div className="cw-floor">
          <section className="k-card cw-whole">
            <header className="k-h"><h2>The whole exchange</h2><span>drag to turn it, press one to open it</span></header>
            {floor.data?.rows.length
              ? <Skyline rows={floor.data.rows} mine={mine} watched={watched} on={shown} open={pick} />
              : <p className="cw-sky waiting">{floor.failed ? "The full list didn't arrive." : <><i className="spin-b" /> Raising {b.total.toLocaleString("en-IN")} towers</>}</p>}
            <p className="k-note">Rises stand up, falls go into the ground. The busiest are in the middle.</p>
          </section>
          <div className="k-stack">
            {!!floor.data?.rows.length && <Spread rows={floor.data.rows} />}
            {o.mine.length > 0 && <Movers title="Yours" list={o.mine} on={shown} open={pick} />}
            <Watching list={eyes.data} on={shown} open={pick} />
          </div>
        </div>
      )}

      <div className="cw-lists">
        {!b && o.mine.length > 0 && <Movers title="Yours" list={o.mine} on={shown} open={pick} />}
        {o.gainers.length > 0 && <Movers title="Rose most" list={o.gainers} on={shown} open={pick} />}
        {o.losers.length > 0 && <Movers title="Fell most" list={o.losers} on={shown} open={pick} />}
      </div>

      <Pictures />
      {o.news.length > 0 && (
        <section className="k-card cw-hl">
          <header><h2>Headlines</h2>
            <div className="pick">{["", ...sources].map((s) => <button key={s} aria-pressed={from === s} onClick={() => setFrom(s)}>{s ? s.replace(/ Markets$/, "") : "All"}</button>)}</div>
          </header>
          <News list={o.news.filter((n) => !from || n.source === from).slice(0, 18)} />
        </section>
      )}
      <Research />
      <p className="k-note">For learning and research. Not SEBI-registered investment advice, and it can&apos;t place a trade.</p>
    </div>
  );
}

/** The market pages that came with a photograph. */
function Pictures() {
  const f = useFeed<{ items: { title: string; link: string; source: string; published: number; image?: string }[] }>("/api/feeds?source=et", { everyMs: 15 * 60_000 });
  const list = (f.data?.items ?? []).filter((x) => x.image).slice(0, 4);
  if (list.length < 2) return null;
  return (
    <div className="cw-pics">
      {list.map((s) => <a key={s.link} className="k-card" href={s.link} target="_blank" rel="noreferrer"><Shot src={s.image} from={s.source} /><h3>{s.title}</h3><span className="k-note">{s.source}{s.published ? `, ${agoSaid(new Date(s.published).toISOString())}` : ""}</span></a>)}
    </div>
  );
}
