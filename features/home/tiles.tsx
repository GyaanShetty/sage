"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Pause, Play, Plus, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { Overview } from "@/core/crowler";
import type { Slab, Size } from "@/core/home/layout";
import type { Home } from "@/core/home/read";
import { greeting } from "@/core/home/say";
import { CHANNELS } from "@/lib/channels";
import { TZ, endOfTodayUtc, startOfTodayUtc, tzDay, tzHour } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { VERSES } from "@/lib/verses";
import { lastDays, useHabits } from "@/features/habits/use-habits";
import { Area, ago, Blank, inr } from "./bits";
import { Sky } from "./sky";

export interface TileProps { home: Home | null; size: Size; slab: Slab; reload: () => void }

const clock = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const post = (url: string, body: object, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; data?: unknown; error?: string } | null>;
const wide = (s: Size) => s[0] !== "1";
const tall = (s: Size) => s[2] === "2";

function dueWord(dueAt: string | null): { text: string; late: boolean } {
  if (!dueAt) return { text: "", late: false };
  const start = Date.parse(startOfTodayUtc()), t = Date.parse(dueAt), days = Math.floor((t - start) / 86_400_000);
  if (days < 0) return { text: days === -1 ? "Yesterday" : `${-days} days late`, late: true };
  if (days === 0) return { text: "Today", late: false };
  if (days === 1) return { text: "Tomorrow", late: false };
  return { text: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(t)), late: false };
}

function Tasks({ home, size, reload }: TileProps) {
  const [gone, setGone] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const rows = (home?.tasks ?? []).filter((t) => !gone.includes(t.id));
  const done = async (id: string) => {
    setGone((g) => [...g, id]); sound.tick();
    const r = await post(`/api/task/${id}`, { status: "done" }, "PATCH");
    if (!r?.ok) { setGone((g) => g.filter((x) => x !== id)); setError("Not saved. Try again."); return; }
    setError(""); notifyDataChanged("tasks"); reload();
  };
  const add = async () => {
    const title = text.trim(); if (!title) return;
    const r = await post("/api/task", { title });
    if (!r?.ok) { setError("Not added. Try again."); return; }
    setText(""); setError(""); notifyDataChanged("tasks"); reload();
  };
  return (
    <>
      <ul className="tk">
        {rows.slice(0, tall(size) ? 40 : 4).map((t) => {
          const d = dueWord(t.dueAt);
          return (
            <li key={t.id}>
              <button onClick={() => void done(t.id)} aria-label={`Finish ${t.title}`}><Check strokeWidth={2.6} aria-hidden /></button>
              <span className={t.priority <= 1 ? "hi" : ""}>{t.title}</span>
              {d.text && <time className={d.late ? "late" : ""}>{d.text}</time>}
            </li>
          );
        })}
      </ul>
      {home && !rows.length && <Blank>{home.doneToday.length ? `Clear. ${home.doneToday.length} finished today.` : "Nothing open."}</Blank>}
      {error && <p className="tl-err" role="alert">{error}</p>}
      <form className="tk-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Plus size={16} aria-hidden /><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a task" aria-label="Add a task" maxLength={300} />
      </form>
    </>
  );
}

interface Weather { temp: number; high: number; low: number; code: number; label: string; wind: number; place: string; aqi?: number | null; hourly?: { temp: number[] } }
function SkyTile({ size }: TileProps) {
  const w = useFeed<Weather>("/api/weather", { everyMs: 15 * 60_000 });
  const hour = tzHour();
  const night = hour < 6 || hour >= 19;
  if (!w.data) return <Blank>{w.loading ? "Looking up" : "No forecast. The weather service did not answer."}</Blank>;
  const d = w.data;
  return (
    <>
      <Sky code={d.code} wind={d.wind} night={night} />
      <div className="sky-in">
        <b className="fig">{Math.round(d.temp)}°</b>
        <span>{d.label}</span>
        <span>{Math.round(d.high)}° high, {Math.round(d.low)}° low{typeof d.aqi === "number" && size !== "1x1" ? `, air ${d.aqi}` : ""}</span>
      </div>
    </>
  );
}

interface Quote { symbol: string; name: string; price: number; change24h: number; spark?: number[] }
function Markets({ size }: TileProps) {
  const f = useFeed<Quote[]>("/api/markets", { everyMs: 2 * 60_000 });
  const list = Array.isArray(f.data) ? f.data : [];
  const [sel, setSel] = useState(0);
  const q = list[sel] ?? list[0];
  if (!q) return <Blank>{f.loading ? "Fetching prices" : "No prices. The market feed did not answer."}</Blank>;
  const up = q.change24h >= 0;
  return (
    <div className="mk">
      <div className="mk-top">
        <b className="fig">{q.price.toLocaleString("en-US", { maximumFractionDigits: q.price > 1000 ? 0 : 2 })}</b>
        <span className={up ? "up" : "dn"}>{up ? "▲" : "▽"} {Math.abs(q.change24h).toFixed(2)}% today</span>
      </div>
      <Area values={q.spark ?? []} tone={up ? "steel" : "wine"} />
      <div className="mk-tabs" role="tablist" aria-label="Instrument">
        {list.slice(0, wide(size) ? 5 : 3).map((x, i) => (
          <button key={x.symbol} role="tab" aria-selected={x === q} onClick={() => { setSel(i); sound.tick(); }}>{x.symbol}</button>
        ))}
      </div>
    </div>
  );
}

function Stocks({ size }: TileProps) {
  const f = useFeed<Overview>("/api/crowler?limit=12", { everyMs: 30 * 60_000 });
  const o = f.data, b = o?.breadth;
  if (!o) return <Blank>{f.loading ? "Asking the crawler" : "The crawler could not be read."}</Blank>;
  if (o.status === "unset" || o.status === "down") return <Blank act={<Link href="/crowler">Set it up</Link>}>The stock crawler isn&apos;t running.</Blank>;
  if (!b) return <Blank act={<Link href="/crowler">Fetch prices</Link>}>Nothing collected yet.</Blank>;
  // His own come first; the market's extremes are company for them.
  const rows = [...o.mine, ...[0, 1, 2, 3, 4].flatMap((i) => [o.gainers[i], o.losers[i]])].filter((m, i, a) => m && a.findIndex((x) => x?.symbol === m.symbol) === i);
  return (
    <div className="stk">
      <div className="stk-top"><b className="fig">{Math.round((b.up / b.total) * 100)}%</b><span>of the NSE rose</span></div>
      <div className="stk-bar" role="img" aria-label={`${b.up} up, ${b.flat} unchanged, ${b.down} down`}><i className="u" style={{ flexGrow: b.up }} /><i style={{ flexGrow: b.flat }} /><i className="d" style={{ flexGrow: b.down }} /></div>
      {tall(size) && <ul>{rows.slice(0, 5).map((m) => <li key={m.symbol}><b>{m.symbol}</b><span className={m.changePct >= 0 ? "up" : "dn"}>{m.changePct >= 0 ? "+" : "−"}{Math.abs(m.changePct).toFixed(1)}%</span></li>)}</ul>}
    </div>
  );
}

interface Subject { id: string; name: string }
const FOCUS = "sage-focus";
function Focus() {
  const subjects = useFeed<{ subjects: Subject[] }>("/api/study", { everyMs: 10 * 60_000, scopes: ["study"] });
  const [mins, setMins] = useState(25);
  const [subject, setSubject] = useState("");
  const [ends, setEnds] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [said, setSaid] = useState("");
  const list = subjects.data?.subjects ?? [];

  // Survives a reload: a timer that a refresh kills is not a timer.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(FOCUS) ?? "null") as { ends: number; mins: number; subject: string } | null;
      if (s?.ends) { setEnds(s.ends); setMins(s.mins); setSubject(s.subject); setNow(Date.now()); }
    } catch { /* nothing running */ }
  }, []);
  const stop = () => { setEnds(null); try { localStorage.removeItem(FOCUS); } catch { /* private window */ } };
  useEffect(() => {
    if (!ends) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() < ends) return;
      stop(); sound.chime();
      if (!subject) { setSaid(`${mins} minutes done.`); return; }
      void post("/api/study", { action: "session", subjectId: subject, session: { minutes: mins } })
        .then((r) => { setSaid(r?.ok ? `${mins} minutes logged.` : `${mins} minutes done, but not logged.`); if (r?.ok) notifyDataChanged("study"); });
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [ends, mins, subject]);

  const left = ends ? Math.max(0, ends - now) : mins * 60_000;
  const m = Math.floor(left / 60_000), s = Math.floor((left % 60_000) / 1000);
  const start = () => {
    const e = Date.now() + mins * 60_000;
    setEnds(e); setNow(Date.now()); setSaid(""); sound.tick();
    try { localStorage.setItem(FOCUS, JSON.stringify({ ends: e, mins, subject })); } catch { /* runs until reload */ }
  };
  return (
    <div className="fc">
      <div className="fc-bar" style={{ transform: `scaleX(${ends ? 1 - left / (mins * 60_000) : 0})` }} aria-hidden />
      <b className="fig" role="timer">{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}</b>
      {said ? <span className="fc-said" role="status">{said}</span> : !ends && (
        <div className="fc-set">
          {[25, 50, 90].map((n) => <button key={n} aria-pressed={mins === n} onClick={() => setMins(n)}>{n}</button>)}
        </div>
      )}
      <div className="fc-go">
        <button onClick={() => (ends ? stop() : start())}>{ends ? <><RotateCcw size={15} aria-hidden />Stop</> : <><Play size={15} aria-hidden />Start</>}</button>
        {list.length > 0 && (
          <select value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!!ends} aria-label="Log it to">
            <option value="">Not logged</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}

function Money() {
  const f = useFeed<{ plan: unknown; status: { totalBudget: number; totalSpent: number; leftToSpend: number } | null }>("/api/budget", { everyMs: 5 * 60_000, scopes: ["finance"] });
  const s = f.data?.status;
  if (!f.data) return <Blank>{f.loading ? "Adding it up" : "Spending could not be read."}</Blank>;
  if (!s) return <Blank act={<Link href="/budget">Set a budget</Link>}>No budget for this month.</Blank>;
  const used = s.totalBudget ? Math.min(1, s.totalSpent / s.totalBudget) : 0;
  return (
    <div className="stat">
      <b className="fig">{inr(s.leftToSpend)}</b>
      <span>{s.leftToSpend < 0 ? "over" : "left"} of {inr(s.totalBudget)}</span>
      <div className="bar" role="img" aria-label={`${Math.round(used * 100)} percent spent`}><i style={{ width: `${used * 100}%` }} /></div>
    </div>
  );
}

interface Ev { id?: string; title?: string; summary?: string; start: string; end?: string; allDay?: boolean; location?: string }
function Agenda({ size }: TileProps) {
  const day = tzDay();
  const url = useMemo(() => { void day; return `/api/calendar?from=${encodeURIComponent(startOfTodayUtc())}&to=${encodeURIComponent(new Date(Date.parse(endOfTodayUtc()) + 86_400_000).toISOString())}`; }, [day]);
  const f = useFeed<{ events: Ev[] }>(url, { everyMs: 5 * 60_000, scopes: ["calendar"] });
  if (!f.data) return <Blank>{f.loading ? "Opening the calendar" : "The calendar could not be read."}</Blank>;
  const now = Date.now();
  const rows = f.data.events.filter((e) => e.allDay || Date.parse(e.end ?? e.start) > now).slice(0, tall(size) ? 9 : 3);
  if (!rows.length) return <Blank act={<Link href="/calendar">Open the calendar</Link>}>Clear today and tomorrow.</Blank>;
  return (
    <ol className="agd">
      {rows.map((e, i) => {
        const on = !e.allDay && Date.parse(e.start) <= now;
        const next = tzDay(new Date(e.start)) !== day && (i === 0 || tzDay(new Date(rows[i - 1].start)) === day);
        return (
          <li key={e.id ?? `${e.start}${i}`} className={on ? "on" : ""}>
            {next && <em>Tomorrow</em>}
            <time>{e.allDay ? "All day" : clock(e.start)}</time><span>{e.title ?? e.summary ?? "Busy"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Habits({ size }: TileProps) {
  const { list, loading, failed, tick, error } = useHabits();
  if (!list) return <Blank>{loading ? "Counting" : failed ? "Habits could not be read." : ""}</Blank>;
  if (!list.length) return <Blank act={<Link href="/habits">Add one</Link>}>No habits yet.</Blank>;
  const days = lastDays(wide(size) ? 14 : 5);
  return (
    <>
      <ul className="hbl">
        {list.slice(0, tall(size) ? 9 : 4).map((h) => (
          <li key={h.id}>
            <span>{h.name}</span>
            <div aria-hidden>{days.map((d) => <i key={d} className={h.days.includes(d) ? "on" : ""} />)}</div>
            <b title={`${h.streak} ${h.unit}s in a row`}>{h.streak}</b>
            <button aria-pressed={h.today} onClick={() => tick(h)} aria-label={`${h.name}, today`}><Check strokeWidth={2.6} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {error && <p className="tl-err" role="alert">{error}</p>}
    </>
  );
}

interface Leet { daily: { title: string; link: string; difficulty: string } | null; stats: { solved: { all: number; easy: number; medium: number; hard: number }; streak: number; todaySolved: number; calendar: Record<string, number> } | null }
function Code({ size }: TileProps) {
  const f = useFeed<Leet>("/api/leetcode", { everyMs: 10 * 60_000 });
  const st = f.data?.stats;
  const cal = st?.calendar;
  const weeks = wide(size) ? 26 : 11;
  const grid = useMemo(() => {
    const today = tzDay();
    const pad = 6 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7);
    return lastDays(weeks * 7 - pad, today).map((d) => cal?.[d] ?? 0);
  }, [cal, weeks]);
  if (!f.data) return <Blank>{f.loading ? "Asking LeetCode" : "LeetCode did not answer."}</Blank>;
  return (
    <div className="lc">
      {st && (
        <div className="lc-n">
          <div><b className="fig">{st.solved.all}</b><span>solved</span></div>
          {wide(size) && <div><b className="fig">{st.streak}</b><span>day streak</span></div>}
        </div>
      )}
      <div className="lc-g" role="img" aria-label={`Problems solved over ${weeks} weeks`}>{grid.map((n, i) => <i key={i} data-n={Math.min(4, n)} />)}</div>
      {f.data.daily && wide(size) && <a className="lc-d" href={f.data.daily.link} target="_blank" rel="noreferrer">{f.data.daily.title}<span>{f.data.daily.difficulty}</span><ArrowUpRight size={15} aria-hidden /></a>}
    </div>
  );
}

function Exam() {
  const f = useFeed<{ countdown: { exam: { name?: string; title?: string; subject?: string }; days: number; headline: string } | null; weakest: { topic: string }[] }>("/api/exam", { everyMs: 30 * 60_000, scopes: ["exam"] });
  if (!f.data) return <Blank>{f.loading ? "Checking" : "Exams could not be read."}</Blank>;
  const c = f.data.countdown;
  if (!c) return <Blank act={<Link href="/exam">Add an exam</Link>}>No exam on the horizon.</Blank>;
  return (
    <div className="stat">
      <b className="fig">{c.days}</b>
      <span>day{c.days === 1 ? "" : "s"} to {c.exam.name ?? c.exam.title ?? c.exam.subject ?? "the exam"}</span>
      {f.data.weakest[0] && <span className="soft">Weakest: {f.data.weakest[0].topic}</span>}
    </div>
  );
}

interface Day { day: string; steps: number | null; sleepHours: number | null }
function Body({ size }: TileProps) {
  const f = useFeed<{ today: Day | null; series: Day[]; goals: { steps: number; sleepHours: number; workoutsPerWeek: number }; workoutsThisWeek: number }>("/api/health?days=14", { everyMs: 10 * 60_000, scopes: ["health"] });
  if (!f.data) return <Blank>{f.loading ? "Checking" : "Health could not be read."}</Blank>;
  const { today, series, goals, workoutsThisWeek } = f.data;
  if (!series.length && !workoutsThisWeek) return <Blank act={<Link href="/health">Log today</Link>}>Nothing logged this fortnight.</Blank>;
  const steps = series.map((d) => d.steps ?? 0);
  return (
    <div className="stat">
      {today?.steps != null ? (
        <>
          <b className="fig">{today.steps.toLocaleString("en-IN")}</b>
          <span>of {goals.steps.toLocaleString("en-IN")} steps</span>
          <span className="soft">{today.sleepHours != null ? `${today.sleepHours.toFixed(1)} h sleep, ` : ""}{workoutsThisWeek} of {goals.workoutsPerWeek} sessions</span>
        </>
      ) : (
        <>
          {/* A dash the size of a headline is not a reading. Lead with the one there is. */}
          <b className="fig">{workoutsThisWeek}</b>
          <span>of {goals.workoutsPerWeek} sessions this week</span>
          <span className="soft">No steps logged today</span>
        </>
      )}
      {wide(size) && steps.some(Boolean) && <Area values={steps} floor />}
    </div>
  );
}

function Verse() {
  const [i, setI] = useState(() => Math.floor(Date.now() / 86_400_000) % VERSES.length);
  const v = VERSES[i % VERSES.length];
  return (
    <button className="vs" onClick={() => { setI((n) => n + 1); sound.tick(); }} title="Another">
      <span lang="sa">{v.dev}</span><p>{v.en}</p><small>Gita {v.src}</small>
    </button>
  );
}

function Tv() {
  const [i, setI] = useState(0);
  const [on, setOn] = useState(false);
  const c = CHANNELS[i];
  const air = useFeed<Record<string, { live: string | null; fallback: { id: string; title: string } | null }>>(on ? `/api/tv/live?ids=${c.id}` : null, { everyMs: 10 * 60_000 });
  const a = air.data?.[c.id];
  const vid = a?.live ?? a?.fallback?.id;
  const src = vid ? `https://www.youtube.com/embed/${vid}?autoplay=1&mute=1` : `https://www.youtube.com/embed/live_stream?channel=${c.id}&autoplay=1&mute=1`;
  return (
    <div className="tvv">
      {on ? <iframe key={src} src={src} title={c.label} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        : <button className="tvv-off" onClick={() => { setOn(true); sound.tick(); }} aria-label={`Play ${c.label}`}><Play aria-hidden /><b>{c.label}</b><span>{c.note}</span></button>}
      <div className="tvv-ch">{CHANNELS.map((x, k) => <button key={x.id} aria-pressed={k === i} onClick={() => { setI(k); setOn(true); }}>{x.label}</button>)}</div>
    </div>
  );
}

interface Msg { id: string; from: string; subject: string; date: string; unread?: boolean }
function MailTile({ size }: TileProps) {
  const f = useFeed<Msg[]>("/api/mail?account=gmail&view=unread", {
    everyMs: 5 * 60_000,
    pick: (j) => { const d = (j as { ok?: boolean; data?: unknown })?.data; const l = Array.isArray(d) ? d : (d as { messages?: unknown })?.messages; return Array.isArray(l) ? (l as Msg[]) : null; },
  });
  if (!f.data) return <Blank act={f.loading ? undefined : <Link href="/settings">Reconnect Google</Link>}>{f.loading ? "Opening the inbox" : "Signed out of Gmail."}</Blank>;
  if (!f.data.length) return <Blank>Nothing unread.</Blank>;
  return (
    <ul className="ml">
      {f.data.slice(0, tall(size) ? 7 : 3).map((m) => (
        <li key={m.id}><Link href="/mail"><b>{m.from.replace(/<.*>/, "").replace(/"/g, "").trim() || m.from}</b><span>{m.subject || "No subject"}</span></Link></li>
      ))}
    </ul>
  );
}

function Music() {
  const f = useFeed<{ playing: boolean; track: string; artist: string; art: string | null; progress: number; duration: number }>("/api/spotify", { everyMs: 20_000 });
  const act = (action: string) => { sound.tick(); void post("/api/spotify", { action }); };
  if (!f.data) return <Blank act={f.loading ? undefined : <Link href="/settings">Connect Spotify</Link>}>{f.loading ? "Listening" : "Spotify is not connected."}</Blank>;
  const d = f.data;
  return (
    <div className="mu">
      {/* eslint-disable-next-line @next/next/no-img-element -- album art from Spotify's CDN, already sized */}
      {d.art && <img src={d.art} alt="" />}
      <div className="mu-in">
        <b>{d.track || "Nothing playing"}</b><span>{d.artist}</span>
        <div>
          <button onClick={() => act("previous")} aria-label="Previous"><SkipBack size={17} aria-hidden /></button>
          <button onClick={() => act(d.playing ? "pause" : "play")} aria-label={d.playing ? "Pause" : "Play"}>{d.playing ? <Pause size={19} aria-hidden /> : <Play size={19} aria-hidden />}</button>
          <button onClick={() => act("next")} aria-label="Next"><SkipForward size={17} aria-hidden /></button>
        </div>
      </div>
    </div>
  );
}

function Brief() {
  const f = useFeed<{ text: string | null; reason?: string }>("/api/brief", { everyMs: 30 * 60_000 });
  if (!f.data) return <Blank>{f.loading ? `${greeting(tzHour())}. Writing it` : "No brief. It did not finish."}</Blank>;
  if (!f.data.text) return <Blank act={<Link href="/settings">Settings</Link>}>No brief: SAGE has no AI key.</Blank>;
  return <p className="bf">{f.data.text}</p>;
}

function Cosmos() {
  const f = useFeed<{ title: string; url: string; explanation: string }>("/api/cosmos", { everyMs: 6 * 60 * 60_000 });
  if (!f.data) return <Blank>{f.loading ? "Asking NASA" : "NASA did not answer."}</Blank>;
  return (
    <a href={f.data.url} target="_blank" rel="noreferrer" className="ph">
      {/* eslint-disable-next-line @next/next/no-img-element -- NASA's own image host */}
      <img src={f.data.url} alt={f.data.title} /><span>{f.data.title}</span>
    </a>
  );
}

function Recall({ home }: TileProps) {
  if (!home) return <Blank>Remembering</Blank>;
  if (!home.recall) return <Blank>Nothing old enough yet. Things you save come back here after three weeks.</Blank>;
  return <Link href={home.recall.href} className="rc"><p>{home.recall.text}</p><span>Saved {ago(home.recall.at)}</span></Link>;
}

export const TILE_VIEWS: Record<string, { view: ComponentType<TileProps>; href?: string }> = {
  tasks: { view: Tasks, href: "/workspace" }, sky: { view: SkyTile }, markets: { view: Markets, href: "/markets" }, stocks: { view: Stocks, href: "/crowler" },
  focus: { view: Focus, href: "/study" }, money: { view: Money, href: "/budget" }, agenda: { view: Agenda, href: "/calendar" },
  habits: { view: Habits, href: "/habits" }, code: { view: Code, href: "/code" }, exam: { view: Exam, href: "/exam" },
  body: { view: Body, href: "/health" }, verse: { view: Verse }, tv: { view: Tv }, mail: { view: MailTile, href: "/mail" },
  music: { view: Music }, brief: { view: Brief }, cosmos: { view: Cosmos }, recall: { view: Recall },
};
