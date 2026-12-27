"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { sayBreadth, type Digest, type Mover, type Overview } from "@/core/crowler";
import { Markdown } from "@/features/chat/components/markdown";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { Company, News } from "./company";
import { Watching } from "./watching";
import { Skyline, type Row } from "./skyline";
import type { Watched } from "@/core/stocks/watch";
import { call, dayName, money, pct, tone } from "./say";
import "./crowler.css";

function Movers({ title, list, on, open }: { title: string; list: Mover[]; on: string | null; open: (s: string) => void }) {
  const most = Math.max(1, ...list.map((m) => Math.abs(m.changePct)));
  return (
    <Box title={title} n="open to close" className="cw-mv">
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
    <Box title="Research a plan" n="never names a stock to buy" className="cw-rs">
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
    </Box>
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
    setOpen(s); setQ(""); setHits(null); sound.tick();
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
  const share = b ? (n: number) => `${((n / Math.max(1, b.total)) * 100).toFixed(1)}%` : null;

  return (
    <div className="pg cw">
      <PageHead title={b ? sayBreadth(b).split(":")[0] : "Nothing collected yet"} facts={[b?.date && `Close of ${dayName(b.date)}`, b && `${b.total.toLocaleString("en-IN")} companies on the NSE`, said]}>
        <div className="cw-find">
          <Search aria-hidden />
          <input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a company" aria-label="Find a company by NSE symbol" onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) pick(hits[0].symbol); if (e.key === "Escape") setQ(""); }} />
          {hits && <ul>{hits.length ? hits.map((h) => <li key={h.symbol}><button onClick={() => pick(h.symbol)}><b>{h.symbol}</b>{h.close !== null && <span>{money(h.close)}</span>}</button></li>) : <li className="cw-note">No symbol contains that. Search by symbol, like INFY.</li>}</ul>}
        </div>
        <button className="act go" onClick={() => void refresh()} disabled={busy}>{fetching}</button>
      </PageHead>

      {b && share ? (
        <Box className="cw-whole">
          <div className="cw-sum">
            <div><b className="up">{b.up.toLocaleString("en-IN")}</b><span>up, {share(b.up)}</span></div>
            <div><b>{b.flat.toLocaleString("en-IN")}</b><span>did not move</span></div>
            <div><b className="dn">{b.down.toLocaleString("en-IN")}</b><span>down, {share(b.down)}</span></div>
            <p className="cw-note">A tower for each company that moved. Rises stand up, falls go into the ground. The busiest are in the middle. Drag to turn it, press one to open it.</p>
          </div>
          {floor.data?.rows.length
            ? <Skyline rows={floor.data.rows} mine={mine} watched={watched} on={open} open={pick} />
            : <p className="cw-sky waiting">{floor.failed ? "The full list didn't arrive." : <><i className="spin-b" /> Raising {b.total.toLocaleString("en-IN")} towers</>}</p>}
          <div className="cw-tilt" aria-hidden><i className="up" style={{ flexGrow: b.up }} /><i style={{ flexGrow: b.flat }} /><i className="dn" style={{ flexGrow: b.down }} /></div>
        </Box>
      ) : (
        <Standby title="No prices in yet" actions={<button className="act go" onClick={() => void refresh()} disabled={busy}>{fetching}</button>}>
          Refresh fetches the last close for every company on the NSE and today&apos;s headlines. It takes about half a minute.
        </Standby>
      )}

      <div ref={file} className="cw-file">{open && <Company key={`${open}|${open === asked ? against ?? "" : ""}`} symbol={open} against={open === asked ? against : undefined} watched={watched.has(open)} open={pick} close={() => setOpen(null)} />}</div>

      <div className="cw-lists">
        <div className="pg-stack">
          <Watching list={eyes.data} on={open} open={pick} />
          {o.mine.length > 0 && <Movers title="Yours" list={o.mine} on={open} open={pick} />}
        </div>
        {o.gainers.length > 0 && <Movers title="Rose most" list={o.gainers} on={open} open={pick} />}
        {o.losers.length > 0 && <Movers title="Fell most" list={o.losers} on={open} open={pick} />}
      </div>

      {o.news.length > 0 && (
        <section className="pg-box cw-hl">
          <header><h2>Headlines</h2>
            <div className="pick">{["", ...sources].map((s) => <button key={s} aria-pressed={from === s} onClick={() => setFrom(s)}>{s ? s.replace(/ Markets$/, "") : "All"}</button>)}</div>
          </header>
          <News list={o.news.filter((n) => !from || n.source === from).slice(0, 18)} />
        </section>
      )}
      <Research />
      <p className="cw-note">For learning and research. Not SEBI-registered investment advice, and it can&apos;t place a trade.</p>
    </div>
  );
}
