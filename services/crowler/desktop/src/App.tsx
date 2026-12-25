import { useEffect, useRef, useState, useCallback } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import {
  api, fmtINR, Digest, DigestRequest, Pulse, Source, Movers, Mover,
  SearchHit, TickerContext, Quote, RefreshResult,
} from "./api";

type Tab = "overview" | "explore" | "watchlist" | "plan";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "explore", label: "Explore" },
  { id: "watchlist", label: "Watchlist" },
  { id: "plan", label: "Research Plan" },
];
const pct = (o: number | null, c: number | null) =>
  o && c && o > 0 ? (100 * (c - o)) / o : 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [movers, setMovers] = useState<Movers | null>(null);
  const [digest, setDigest] = useState<Digest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    api.pulse().then(setPulse).catch(() => {});
    api.movers(8).then(setMovers).catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function refresh() {
    setRefreshing(true);
    setToast("Pulling latest prices & news…");
    try {
      const r: RefreshResult = await api.refresh();
      load();
      const bits = [
        r.prices_added ? `${r.prices_added.toLocaleString("en-IN")} prices (${r.price_date})` : null,
        r.news_added ? `${r.news_added} news` : null,
      ].filter(Boolean);
      setToast(bits.length ? `Updated: ${bits.join(" · ")}` : "No new data (market/feeds quiet or offline).");
    } catch {
      setToast("Refresh failed — backend offline?");
    } finally {
      setRefreshing(false);
      setTimeout(() => setToast(null), 4500);
    }
  }

  return (
    <>
      <TopBar asof={pulse?.date ?? null} onRefresh={refresh} refreshing={refreshing} />
      <Tape movers={movers} />
      <nav className="nav">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </nav>
      <div className="page">
        {tab === "overview" && <Overview pulse={pulse} movers={movers} goPlan={() => setTab("plan")} />}
        {tab === "explore" && <Explore />}
        {tab === "watchlist" && <Watchlist />}
        {tab === "plan" && <PlanView digest={digest} setDigest={setDigest} />}
        <div className="foot">
          Research &amp; education, not personalized or SEBI-registered advice. It never tells you
          which securities to buy or sell. Prices &amp; news are crawled to a local database on this machine.
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

/* ------------------------------- Top bar -------------------------------- */
function TopBar({ asof, onRefresh, refreshing }: { asof: string | null; onRefresh: () => void; refreshing: boolean }) {
  return (
    <div className="topbar">
      <div className="brand">
        <div className="mk">S</div>
        <div className="nm">STOCK<b>CROWLER</b></div>
      </div>
      <div className="topbar-right">
        {asof && <span className="asof">EOD {asof}</span>}
        <button className="btn sm" onClick={onRefresh} disabled={refreshing}>
          {refreshing ? "↻ Refreshing…" : "↻ Refresh data"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ Ticker tape ----------------------------- */
function Tape({ movers }: { movers: Movers | null }) {
  if (!movers) return <div className="tape" />;
  const items: Mover[] = [];
  const g = movers.gainers, l = movers.losers;
  for (let i = 0; i < Math.max(g.length, l.length); i++) {
    if (g[i]) items.push(g[i]);
    if (l[i]) items.push(l[i]);
  }
  if (items.length === 0) return <div className="tape" />;
  const Row = () => (
    <div className="tape-track">
      {items.concat(items).map((m, i) => (
        <span className="tape-item" key={i}>
          <span className="s">{m.symbol}</span>
          <span className={m.change_pct >= 0 ? "up" : "down"}>
            {m.change_pct >= 0 ? "▲" : "▼"} {Math.abs(m.change_pct).toFixed(2)}%
          </span>
        </span>
      ))}
    </div>
  );
  return <div className="tape"><Row /></div>;
}

/* ------------------------------- Overview ------------------------------- */
function Overview({ pulse, movers, goPlan }: { pulse: Pulse | null; movers: Movers | null; goPlan: () => void }) {
  return (
    <>
      <div className="sec-title">Market overview</div>
      {pulse && pulse.date ? (
        <>
          <div className="tiles">
            <div className="tile">
              <div className="k">Breadth</div>
              <div className="v" style={{ color: pulse.breadth_pct >= 50 ? "var(--up)" : "var(--down)" }}>{pulse.breadth_pct}%</div>
              <div className="breadth"><div className="fill" style={{ width: `${pulse.breadth_pct}%` }} /></div>
            </div>
            <div className="tile">
              <div className="k">Advancing</div>
              <div className="v up">{pulse.advancers.toLocaleString("en-IN")}</div>
              <div className="sub dim">of {pulse.total.toLocaleString("en-IN")} names</div>
            </div>
            <div className="tile">
              <div className="k">Declining</div>
              <div className="v down">{pulse.decliners.toLocaleString("en-IN")}</div>
              <div className="sub dim">{pulse.unchanged} unchanged</div>
            </div>
            <div className="tile">
              <div className="k">Avg move</div>
              <div className="v" style={{ color: pulse.avg_change >= 0 ? "var(--up)" : "var(--down)" }}>
                {pulse.avg_change >= 0 ? "+" : ""}{pulse.avg_change}%
              </div>
              <div className="sub dim">intraday open→close</div>
            </div>
          </div>

          {movers && (
            <>
              <div className="sec-title">Today's movers</div>
              <div className="grid-2">
                <MoversTable title="Top gainers" rows={movers.gainers} up />
                <MoversTable title="Top losers" rows={movers.losers} />
              </div>
            </>
          )}

          <div className="sec-title">Build a plan</div>
          <div className="cta">
            <div>
              <h3>Turn your goals into a research digest</h3>
              <p>Describe your plan → the AI scans the tape &amp; the news → a framework with reasons.</p>
            </div>
            <button className="btn accent" onClick={goPlan}>Open Research Plan →</button>
          </div>
        </>
      ) : (
        <div className="panel pad empty">No market data yet. Hit <b>↻ Refresh data</b> up top to pull the latest EOD prices.</div>
      )}
    </>
  );
}

function MoversTable({ title, rows, up }: { title: string; rows: Mover[]; up?: boolean }) {
  return (
    <div className="panel">
      <table className="tbl">
        <thead><tr><th>{title}</th><th className="num">Close</th><th className="num">Chg%</th></tr></thead>
        <tbody>
          {rows.slice(0, 6).map((m) => (
            <tr key={m.symbol}>
              <td className="sym">{m.symbol}</td>
              <td className="num">{fmtINR(m.close)}</td>
              <td className="num"><span className={`pill ${up ? "up" : "down"}`}>{m.change_pct >= 0 ? "+" : ""}{m.change_pct}%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------------- Ticker search box -------------------------- */
function TickerSearch({ onPick, placeholder }: { onPick: (sym: string) => void; placeholder: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (q.trim().length < 1) { setHits([]); return; }
    timer.current = window.setTimeout(() => {
      api.searchTickers(q.trim()).then(setHits).catch(() => setHits([]));
    }, 180);
    return () => window.clearTimeout(timer.current);
  }, [q]);
  return (
    <div className="search">
      <input type="text" value={q} placeholder={placeholder}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && hits.length > 0 && (
        <ul className="hits">
          {hits.map((h) => (
            <li key={h.symbol} onClick={() => { onPick(h.symbol); setQ(""); setHits([]); setOpen(false); }}>
              <span>{h.symbol} <span className="dim">{h.exchange}</span></span>
              <span className="muted">{fmtINR(h.close)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------- Explore -------------------------------- */
function Explore() {
  const [a, setA] = useState<TickerContext | null>(null);
  const [b, setB] = useState<TickerContext | null>(null);
  const [cmp, setCmp] = useState(false);
  const pick = (set: (c: TickerContext) => void) => (sym: string) =>
    api.tickerContext(sym).then(set).catch(() => {});
  return (
    <>
      <div className="sec-title row" style={{ display: "flex" }}>
        <span>Explore any stock · 2,900+ names</span>
        <button className="btn sm" onClick={() => setCmp((v) => !v)}>{cmp ? "– Single" : "+ Compare two"}</button>
      </div>
      <div className={cmp ? "grid-2" : ""}>
        <div className="panel pad">
          <TickerSearch onPick={pick(setA)} placeholder="Search a ticker — INFY, RELIANCE, TATAMOTORS…" />
          {a ? <TickerCard c={a} /> : <div className="empty">Search a symbol to see price, sector, your holding &amp; recent news.</div>}
        </div>
        {cmp && (
          <div className="panel pad">
            <TickerSearch onPick={pick(setB)} placeholder="Compare with — e.g. TCS…" />
            {b ? <TickerCard c={b} /> : <div className="empty">Pick a second stock to compare side by side.</div>}
          </div>
        )}
      </div>
    </>
  );
}

function TickerCard({ c }: { c: TickerContext }) {
  const ch = c.price ? pct(c.price.open, c.price.close) : 0;
  return (
    <div style={{ marginTop: 14 }}>
      <div className="tc-head">
        <div className="sym">{c.symbol}{c.held && <span className="held">HELD</span>}</div>
        {c.price && (
          <div className="px">{fmtINR(c.price.close)} <span className={ch >= 0 ? "up" : "down"} style={{ fontSize: 13 }}>{ch >= 0 ? "+" : ""}{ch.toFixed(2)}%</span></div>
        )}
      </div>
      <p className="muted small">{c.what_this_is}</p>
      <p>{c.fit}</p>
      {c.news.length > 0 && (
        <>
          <div className="sec-title" style={{ marginTop: 12 }}>Recent news</div>
          {c.news.map((n, i) => (
            <div key={i} style={{ marginBottom: 6, fontSize: 13.5 }}>
              <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
              <span className="dim small"> — {n.source}</span>
            </div>
          ))}
        </>
      )}
      <p className="disclaimer">{c.disclaimer}</p>
    </div>
  );
}

/* ------------------------------ Watchlist ------------------------------- */
const WKEY = "sc_watchlist";
function useWatchlist(): [string[], (s: string) => void, (s: string) => void] {
  const [list, setList] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(WKEY) || "[]"); } catch { return []; }
  });
  const save = (next: string[]) => { setList(next); localStorage.setItem(WKEY, JSON.stringify(next)); };
  const add = (s: string) => { s = s.toUpperCase(); if (!list.includes(s)) save([...list, s]); };
  const remove = (s: string) => save(list.filter((x) => x !== s));
  return [list, add, remove];
}

function Watchlist() {
  const [list, add, remove] = useWatchlist();
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  useEffect(() => {
    list.forEach((s) => {
      if (!quotes[s]) api.quote(s).then((q) => setQuotes((prev) => ({ ...prev, [s]: q }))).catch(() => {});
    });
  }, [list]); // eslint-disable-line

  return (
    <>
      <div className="sec-title">Your watchlist</div>
      <div className="panel pad" style={{ marginBottom: 14 }}>
        <TickerSearch onPick={add} placeholder="Add a ticker to your watchlist…" />
      </div>
      {list.length === 0 ? (
        <div className="panel pad empty">Nothing on your watchlist yet. Search above to pin names — they're saved on this machine.</div>
      ) : (
        <div className="panel">
          <table className="tbl">
            <thead><tr><th>Symbol</th><th className="num">Close</th><th className="num">Chg%</th><th className="num"></th></tr></thead>
            <tbody>
              {list.map((s) => {
                const q = quotes[s];
                const ch = q ? pct(q.open, q.close) : 0;
                return (
                  <tr key={s}>
                    <td className="sym">{s}</td>
                    <td className="num">{q ? fmtINR(q.close) : "…"}</td>
                    <td className="num"><span className={ch >= 0 ? "up" : "down"}>{q && q.close ? `${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%` : "—"}</span></td>
                    <td className="num"><button className="btn sm" onClick={() => remove(s)}>Remove</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ----------------------------- Research Plan ---------------------------- */
const HORIZONS = [
  { v: "short", t: "Short", d: "within 3 years" },
  { v: "medium", t: "Medium", d: "3 – 7 years" },
  { v: "long", t: "Long", d: "7+ years" },
];
const RISKS = [
  { v: "low", t: "Low", d: "keep it stable" },
  { v: "medium", t: "Medium", d: "some swings ok" },
  { v: "high", t: "High", d: "ride big swings" },
];
const SCAN_STEPS = [
  "Reading your plan",
  "Scanning the day's market tape",
  "Scanning recent news headlines",
  "Mapping a fitting allocation framework",
  "Writing your research digest",
];

function PlanView({ digest, setDigest }: { digest: Digest | null; setDigest: (d: Digest | null) => void }) {
  if (digest) return <DigestView d={digest} onReset={() => setDigest(null)} />;
  return <GoalForm onDone={setDigest} />;
}

function GoalForm({ onDone }: { onDone: (d: Digest) => void }) {
  const [goal, setGoal] = useState("");
  const [horizon, setHorizon] = useState("medium");
  const [risk, setRisk] = useState("medium");
  const [amount, setAmount] = useState("");
  const [constraints, setConstraints] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setErr(null); setStep(0);
    const req: DigestRequest = {
      goal_text: goal.trim(), horizon, risk,
      monthly_amount: amount ? Number(amount) : null, constraints: constraints.trim(),
    };
    const t0 = Date.now();
    const iv = setInterval(() => setStep((s) => Math.min(s + 1, SCAN_STEPS.length - 1)), 500);
    try {
      const d = await api.digest(req);
      const min = SCAN_STEPS.length * 500, el = Date.now() - t0;
      if (el < min) await sleep(min - el);
      clearInterval(iv); setStep(SCAN_STEPS.length); onDone(d);
    } catch (e: any) {
      clearInterval(iv); setErr(e?.message ?? "Request failed — backend on :8787?"); setBusy(false);
    }
  }

  if (busy) return (
    <div className="panel scan">
      <div className="orb" />
      <ul>{SCAN_STEPS.map((s, i) => <li key={i} className={i < step ? "done" : i === step ? "on" : ""}>{s}</li>)}</ul>
    </div>
  );

  return (
    <>
      <div className="sec-title">Research plan</div>
      <div className="panel pad">
        <div className="field">
          <label>What are you investing for? Be specific.</label>
          <textarea rows={3} value={goal} onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g. Build a retirement corpus by 55, and a house down-payment in ~6 years. I already invest in index funds and want to balance the rest." />
        </div>
        <div className="field">
          <label>When will you need most of this money?</label>
          <div className="seg">{HORIZONS.map((h) => (
            <button key={h.v} className={horizon === h.v ? "on" : ""} onClick={() => setHorizon(h.v)}><span className="t">{h.t}</span><span className="d muted">{h.d}</span></button>
          ))}</div>
        </div>
        <div className="field">
          <label>How much market swing can you tolerate?</label>
          <div className="seg">{RISKS.map((r) => (
            <button key={r.v} className={risk === r.v ? "on" : ""} onClick={() => setRisk(r.v)}><span className="t">{r.t}</span><span className="d muted">{r.d}</span></button>
          ))}</div>
        </div>
        <div className="field">
          <label>How much can you invest each month? <span className="muted">(optional, ₹)</span></label>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25000" />
        </div>
        <div className="field">
          <label>Any constraints or preferences? <span className="muted">(optional)</span></label>
          <textarea rows={2} value={constraints} onChange={(e) => setConstraints(e.target.value)}
            placeholder="e.g. avoid tobacco; already have an emergency fund; prefer SIPs over lump sum." />
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn accent block" onClick={submit}>Build my research digest →</button>
      </div>
    </>
  );
}

function downloadDigest(d: Digest) {
  const lines = [
    `# Stock Crowler — research digest`,
    ``,
    `Profile: ${d.framework.label} · allocation ${d.framework.equity}% equity / ${d.framework.debt}% debt / ${d.framework.gold}% gold`,
    ``,
    d.digest_md,
    ``,
    `## Sources`,
    ...d.sources.map((s) => `- [${s.title}](${s.url}) — ${s.source}`),
    ``,
    `_${d.disclaimer}_`,
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "stock-crowler-digest.md";
  a.click(); URL.revokeObjectURL(url);
}

function DigestView({ d, onReset }: { d: Digest; onReset: () => void }) {
  const f = d.framework;
  const data = [
    { name: "Equity", value: f.equity, color: "#4c8dff" },
    { name: "Debt", value: f.debt, color: "#2de2a6" },
    { name: "Gold", value: f.gold, color: "#e0a93c" },
  ].filter((x) => x.value > 0);
  return (
    <>
      <div className="digest-head" style={{ marginTop: 6 }}>
        <span className={`tag ${d.mode === "llm" ? "ai" : ""}`}>{d.mode === "llm" ? `AI · ${d.model}` : "Offline template · add an Anthropic key for AI prose"}</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn sm" onClick={() => downloadDigest(d)}>↓ Export .md</button>
          <button className="btn sm" onClick={() => window.print()}>⎙ Print / PDF</button>
          <button className="btn sm" onClick={onReset}>← New plan</button>
        </div>
      </div>

      <div className="panel pad">
        <div className="sec-title" style={{ marginTop: 0 }}>{f.label} framework</div>
        <div className="alloc">
          <div style={{ position: "relative", height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} startAngle={90} endAngle={-270} stroke="none" paddingAngle={2}>
                  {data.map((e) => <Cell key={e.name} fill={e.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="alloc-mid"><div className="k">Equity</div><div className="v">{f.equity}%</div></div>
          </div>
          <div>
            {data.map((x) => (
              <div className="legrow" key={x.name}>
                <span className="nm"><i className="dot" style={{ background: x.color }} />{x.name}</span>
                <span className="mono">{x.value}%</span>
              </div>
            ))}
            <p className="small muted" style={{ marginTop: 10 }}>{f.basis}</p>
          </div>
        </div>
      </div>

      <div className="panel pad"><div className="digest-body"><Markdown md={d.digest_md} /></div></div>

      {d.sources.length > 0 && (
        <>
          <div className="sec-title row" style={{ display: "flex" }}><span>News the scan read</span><span className="dim">{d.sources.length} headlines</span></div>
          <div className="news-grid">
            {d.sources.map((s: Source) => (
              <div className="news-card" key={s.n}>
                <div className="src">{s.source}</div>
                <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
              </div>
            ))}
          </div>
        </>
      )}

      {d.market_snapshot?.date && (
        <>
          <div className="sec-title">Market snapshot · {d.market_snapshot.date} · context only</div>
          <div className="grid-2">
            <MoversTable title="Movers up" rows={d.market_snapshot.gainers} up />
            <MoversTable title="Movers down" rows={d.market_snapshot.losers} />
          </div>
        </>
      )}
      <p className="disclaimer">{d.disclaimer}</p>
    </>
  );
}

/* ----------------------------- Markdown mini ---------------------------- */
function Markdown({ md }: { md: string }) {
  const lines = md.split("\n");
  const out: JSX.Element[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={`ul-${out.length}`}>{list.map((t, i) => <li key={i}>{inline(t)}</li>)}</ul>); list = []; } };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    if (line.startsWith("## ")) { flush(); out.push(<h2 key={i}>{inline(line.slice(3))}</h2>); }
    else if (line.startsWith("# ")) { flush(); out.push(<h2 key={i}>{inline(line.slice(2))}</h2>); }
    else if (line.startsWith("- ")) { list.push(line.slice(2)); }
    else if (line.trim() === "") { flush(); }
    else { flush(); out.push(<p key={i}>{inline(line)}</p>); }
  });
  flush();
  return <>{out}</>;
}
function inline(text: string): (string | JSX.Element)[] {
  const parts: (string | JSX.Element)[] = [];
  const re = /(\*\*[^*]+\*\*|_[^_]+_)/g;
  let last = 0, k = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else parts.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
