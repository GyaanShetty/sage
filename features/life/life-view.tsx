"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Pencil, Plus, SquareTerminal } from "lucide-react";
import "@/components/page.css";
import { Standby } from "@/components/standby";
import { AREAS, isArea, WEEKS, type Area, type Goal, type Hours, type Life, type Next, type Zoom } from "@/core/life";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import type { Cell, Shape } from "./block";
import { Stage } from "./stage";
import { useTicks } from "./use-ticks";
import "./life.css";

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }); return (d: string) => f.format(new Date(`${d}T00:00:00Z`)); };
const short = fmt({ day: "numeric", month: "short" }), full = fmt({ weekday: "long", day: "numeric", month: "long" }), dow = fmt({ weekday: "short", day: "numeric" });
const pct = (v: number) => `${Math.round(v * 100)}%`;
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const isZoom = (v: unknown): v is Zoom => v === "year" || v === "week" || v === "day";
const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable], dialog");

/** The last fourteen weeks, broken where there is nothing to draw. */
function Spark({ of }: { of: (number | null)[] }) {
  const runs: string[][] = [[]];
  of.forEach((v, i) => { if (v === null) { if (runs[runs.length - 1].length) runs.push([]); } else runs[runs.length - 1].push(`${(i * 60) / (of.length - 1)},${(17 - v * 16).toFixed(1)}`); });
  return (
    <svg className="life-spark" viewBox="-1 0 62 18" aria-hidden>
      <path d="M0 17.5H60" className="base" />
      {runs.filter((r) => r.length).map((r) => (r.length === 1 ? <circle key={r[0]} cx={r[0].split(",")[0]} cy={r[0].split(",")[1]} r="1.4" /> : <polyline key={r[0]} points={r.join(" ")} />))}
    </svg>
  );
}

function Line({ item, done, onTick, who }: { item: Next; done: boolean; onTick: (on: boolean) => void; who?: string }) {
  const detail = [who, item.detail].filter(Boolean).join(", ");
  if (!item.act) return <Link className="life-todo go" href={item.href}><ArrowUpRight size={14} strokeWidth={1.75} aria-hidden /><span>{item.text}</span>{detail && <em className={item.late ? "bad" : ""}>{detail}</em>}</Link>;
  return (
    <label className="life-todo">
      <input type="checkbox" checked={done} onChange={(e) => onTick(e.target.checked)} />
      <span>{item.text}</span>{detail && !done && <em className={item.late ? "bad" : ""}>{detail}</em>}
    </label>
  );
}

function GoalBox({ area, goal }: { area: Area; goal: Goal | null }) {
  const [open, setOpen] = useState(false), [error, setError] = useState("");
  const [draft, setDraft] = useState<Goal>(goal ?? { text: "", done: 0 });
  const edit = () => { setDraft(goal ?? { text: "", done: 0 }); setError(""); setOpen(true); };
  async function save(e: FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/life", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ area: area.id, ...draft }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setOpen(false); notifyDataChanged("life"); } else setError("Not saved. Try again.");
  }
  if (open) return (
    <form className="life-goal" onSubmit={save}>
      <input className="fld" autoFocus value={draft.text} maxLength={120} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="What are you working towards?" aria-label="Goal" />
      <label>By<input className="fld" type="date" value={draft.by ?? ""} onChange={(e) => setDraft({ ...draft, by: e.target.value || undefined })} /></label>
      <label>{draft.done}% there<input type="range" min={0} max={100} step={5} value={draft.done} onChange={(e) => setDraft({ ...draft, done: Number(e.target.value) })} /></label>
      <div><button className="act go" type="submit">{draft.text.trim() || !goal ? "Save goal" : "Remove goal"}</button><button className="act" type="button" onClick={() => setOpen(false)}>Cancel</button></div>
      {error && <p className="bad" role="alert">{error}</p>}
    </form>
  );
  if (!goal) return <button className="life-pull" onClick={edit}><span>Set a goal</span><Plus size={14} aria-hidden /></button>;
  return (
    <button className="life-goal-on" onClick={edit} aria-label={`Change the goal: ${goal.text}`}>
      <span>{goal.text}<Pencil size={12} aria-hidden /></span>
      <i><u style={{ width: `${goal.done}%` }} /></i>
      <em>{goal.done}% there{goal.by ? `, by ${short(goal.by)} ${goal.by.slice(0, 4)}` : ""}</em>
    </button>
  );
}

/** Writes a task, tagged so that it lands back in this area. */
function AddTodo({ area }: { area: Area }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setError("");
    const send = (url: string, method: string, body: object) => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
    const made = await send("/api/task", "POST", { title: text.trim() });
    const tagged = made?.ok && (area.id === "work" || (await send(`/api/task/${made.data.id}`, "PATCH", { tags: [area.id] }))?.ok);
    setBusy(false);
    if (made?.ok) { setText(""); notifyDataChanged("tasks"); }
    if (!made?.ok) setError("Not saved. Try again."); else if (!tagged) setError("Saved, but under Work.");
  }
  return (
    <form className="life-add" onSubmit={add}>
      <input className="fld" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add something to do" aria-label={`Something to do, ${AREAS.find((a) => a.id === area.id)!.name}`} />
      <button className="act icon" type="submit" disabled={busy || !text.trim()} aria-label="Add"><Plus size={14} aria-hidden /></button>
      {error && <p className="bad" role="alert">{error}</p>}
    </form>
  );
}

const LEGEND: Record<Zoom, string> = {
  year: "Height is how much of that week's plan got done. Red is under a third. Flat and dark means nothing was written down.",
  week: "Height is how much of that day's plan got done. Red is under a third. Flat and dark means nothing was written down.",
  day: "Height is minutes in that hour. Anything logged without a length is drawn as five.",
};

export function LifeView() {
  const feed = useFeed<Life>("/api/life", { everyMs: 2 * 60_000 });
  const params = useSearchParams(), router = useRouter();
  const [zoom, setZoom] = useState<Zoom>("year"), [row, setRow] = useState<number | null>(null), [cell, setCell] = useState<Cell | null>(null);
  const [week, setWeek] = useState(WEEKS - 1), [back, setBack] = useState(0);
  const ticks = useTicks();
  const life = feed.data;

  // "Money this week", typed into the Core, arrives as an address.
  useEffect(() => {
    const a = params.get("area"), z = params.get("zoom");
    if (!a && !z) return;
    setRow(isArea(a) ? AREAS.findIndex((x) => x.id === a) : null);
    if (isZoom(z)) { setZoom(z); setWeek(WEEKS - 1); setBack(0); }
    setCell(null);
    router.replace("/dashboard", { scroll: false });
  }, [params, router]);

  const day = life ? life.span[life.span.length - 1 - back] : null;
  const past = useFeed<Hours>(zoom === "day" && back && day ? `/api/life?day=${day}` : null);
  const hours = back ? (past.data?.day === day ? past.data : null) : life?.hours ?? null;

  const view = useMemo(() => {
    if (!life) return null;
    if (zoom === "year") {
      const ends = life.weeks.health.map((_, i) => life.span[i * 7 + 6]);
      return { n: WEEKS, now: WEEKS - 1, judge: true, values: AREAS.map((a) => life.weeks[a.id]), labels: ends.map((d, i) => (i === WEEKS - 1 ? "Now" : i % 4 === 3 ? short(d) : "")), name: (i: number) => (i === WEEKS - 1 ? "The last 7 days" : `Week to ${short(ends[i])}`) };
    }
    if (zoom === "week") {
      const from = week * 7, ds = life.span.slice(from, from + 7), now = ds.indexOf(life.today);
      return { n: 7, now, judge: true, values: AREAS.map((a) => life.days[a.id].slice(from, from + 7)), labels: ds.map((d) => (d === life.today ? "Today" : dow(d))), name: (i: number) => (ds[i] === life.today ? "Today" : full(ds[i])) };
    }
    return { n: 24, now: back ? -1 : life.hour, judge: false, values: AREAS.map((a) => Array.from({ length: 24 }, (_, h) => (hours?.rows[a.id][h] ? hours.rows[a.id][h] / 60 : null))), labels: Array.from({ length: 24 }, (_, h) => (h % 3 ? "" : hh(h))), name: (i: number) => `${hh(i)}${back && day ? ` on ${short(day)}` : ""}` };
  }, [life, zoom, week, back, day, hours]);

  const shape = useMemo<Shape | null>(() => view && { n: view.n, now: view.now, judge: view.judge, values: view.values, row, cell }, [view, row, cell]);

  const go = (z: Zoom) => { setZoom(z); setWeek(WEEKS - 1); setBack(0); setCell(null); };
  const pickRow = (r: number) => { setRow((was) => (was === r ? null : r)); setCell(null); };
  const enter = ([r, i]: Cell) => {
    setRow(r); setCell(null);
    if (zoom === "year") { setWeek(i); setZoom("week"); }
    else if (zoom === "week") { setBack((WEEKS - 1 - week) * 7 + (6 - i)); setZoom("day"); }
  };
  const step = (by: number) => { setCell(null); if (zoom === "week") setWeek((w) => Math.min(WEEKS - 1, Math.max(0, w + by))); else setBack((b) => Math.min(WEEKS * 7 - 1, Math.max(0, b - by))); };
  const say = ([r, i]: Cell) => {
    if (!view) return "";
    const v = view.values[r][i], who = AREAS[r].name;
    if (v === null) return `${who}, ${view.name(i)}: ${zoom === "day" ? "nothing" : "nothing written down"}`;
    return `${who}, ${view.name(i)}: ${zoom === "day" ? `${Math.round(v * 60)} min${!back && life && i > life.hour ? " to come" : ""}` : `${pct(v)} of plan`}`;
  };

  const keys = useRef({ go, clear: () => { setRow(null); setCell(null); } });
  keys.current = { go, clear: () => { setRow(null); setCell(null); } };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e.target)) return;
      const z = ({ y: "year", w: "week", d: "day" } as Record<string, Zoom>)[e.key];
      if (z) keys.current.go(z);
      else if (e.key === "Escape") keys.current.clear();
      else if (e.key === "/") { e.preventDefault(); window.dispatchEvent(new Event("sage:open-core")); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // The strip opens on what's left of today, not on this morning.
  const strip = useRef<HTMLDivElement>(null), gone = life ? life.slots.findIndex((s) => !s.past) : 0;
  useEffect(() => {
    const el = strip.current, at = el?.children[gone < 0 ? el.children.length - 1 : gone] as HTMLElement | undefined;
    if (el && at) el.scrollLeft = at.offsetLeft - el.offsetLeft;
  }, [gone]);

  if (!life || !view || !shape) return feed.failed
    ? <div className="pg"><Standby sight="radar" title="The database did not answer">Nothing is lost. This page tries again by itself.</Standby></div>
    : <div className="life-wait"><span><i className="spin-b" aria-hidden /> Reading your year</span></div>;

  const area = row === null ? null : life.areas[row];
  const lately = AREAS.map((a, r) => ({ r, v: life.weeks[a.id][WEEKS - 1] })).filter((x): x is { r: number; v: number } => x.v !== null).sort((a, b) => a.v - b.v);
  const whole = mean(lately.map((x) => x.v));
  const first = life.areas.flatMap((a, r) => ticks.merge(a.next, r).map((item, i) => ({ item, r, order: (item.late ? 0 : item.detail === "today" || item.detail === "today matters" ? 1 : item.act ? 2 : 3) * 10 + i })))
    .sort((a, b) => Number(!!ticks.done[a.item.id]) - Number(!!ticks.done[b.item.id]) || a.order - b.order).slice(0, 6);
  const deeper = cell && zoom !== "day" ? cell : null;

  return (
    <div className="life">
      <nav className="life-areas" aria-label="Areas">
        {life.areas.map((a, r) => (
          <button key={a.id} className="life-area" aria-pressed={row === r} onClick={() => pickRow(r)}>
            <span className="n">{AREAS[r].name}</span><b className={a.bad ? "bad" : ""}>{a.value}</b>
            <Spark of={life.weeks[a.id].slice(-14)} /><span className="s">{a.say}</span>
          </button>
        ))}
      </nav>

      <section className="life-main" aria-label="Your year">
        <div className="life-tools">
          <div className="pick" role="group" aria-label="How far back">
            {(["year", "week", "day"] as const).map((z) => <button key={z} aria-pressed={zoom === z} onClick={() => go(z)}>{z[0].toUpperCase() + z.slice(1)}</button>)}
          </div>
          {zoom !== "year" && (
            <div className="life-step">
              <button className="act icon" onClick={() => step(-1)} aria-label={`The ${zoom} before`} disabled={zoom === "week" ? week === 0 : back >= WEEKS * 7 - 1}>‹</button>
              <span>{zoom === "week" ? (week === WEEKS - 1 ? "Last 7 days" : `Week to ${short(life.span[week * 7 + 6])}`) : back ? full(day!) : "Today"}</span>
              <button className="act icon" onClick={() => step(1)} aria-label={`The ${zoom} after`} disabled={zoom === "week" ? week === WEEKS - 1 : back === 0}>›</button>
            </div>
          )}
          <Link className="act life-console" href="/console"><SquareTerminal aria-hidden /> Console</Link>
        </div>
        <Stage shape={shape} labels={view.labels} say={say} onRow={pickRow} onCell={(c) => { setCell(c); setRow(c ? c[0] : null); }} onEnter={enter} />
        <p className="life-leg">{zoom === "day" && back > 0 && !hours ? (past.failed ? "That day could not be read." : "Reading that day.") : LEGEND[zoom]}</p>
      </section>

      <aside className="life-detail" aria-label={area ? AREAS[row!].name : "This week"}>
        {ticks.error && <p className="bad" role="alert">{ticks.error}</p>}
        {cell && <div className="life-cell"><p>{say(cell)}</p>{deeper && <button className="act" onClick={() => enter(deeper)}>Open that {zoom === "year" ? "week" : "day"}</button>}</div>}
        {area ? (
          <>
            <h2>{AREAS[row!].name}</h2>
            <p className={`life-big${area.bad ? " bad" : ""}`}>{area.value}</p><p className="dim">{area.say}</p>
            <h3>Goal</h3><GoalBox key={area.id} area={area} goal={area.goal} />
            <h3>Next</h3>
            {ticks.merge(area.next, row!).map((n) => <Line key={n.id} item={n} done={!!ticks.done[n.id]} onTick={(on) => void ticks.tick(n, row!, on)} />)}
            <AddTodo key={`${area.id}-add`} area={area} />
            {area.facts.length > 0 && <h3>Right now</h3>}
            {area.facts.map((f) => <div className="life-fact" key={f.label}><span>{f.label}</span><b className={f.bad ? "bad" : ""}>{f.value}</b></div>)}
            <h3>Open</h3>
            <div className="life-opens">{area.opens.map((o) => <Link key={o.href} className="act" href={o.href}>{o.label}</Link>)}</div>
          </>
        ) : (
          <>
            <h2>Last 7 days</h2>
            <p className="life-big">{whole === null ? "Nothing yet" : pct(whole)}</p>
            <p className="dim">{whole === null ? "Tick something off and it shows up here." : `of the plan got done, across ${lately.length} of ${AREAS.length} areas`}</p>
            {lately.length > 0 && <h3>Needs you most</h3>}
            {lately.slice(0, 3).map(({ r, v }) => <button key={r} className="life-pull" onClick={() => pickRow(r)}><span>{AREAS[r].name}</span><em>{pct(v)}</em></button>)}
            <h3>Do first</h3>
            {first.length ? first.map(({ item, r }) => <Line key={item.id} item={item} who={AREAS[r].name} done={!!ticks.done[item.id]} onTick={(on) => void ticks.tick(item, r, on)} />) : <p className="dim">Nothing waiting.</p>}
            {life.noticed && <><h3>SAGE noticed</h3><p>{life.noticed}</p></>}
          </>
        )}
      </aside>

      <section className="life-plan" aria-label="Today">
        <h2>Today</h2>
        {life.slots.length ? (
          <div className="life-slots" ref={strip}>
            {life.slots.map((s, i) => {
              const r = AREAS.findIndex((a) => a.id === s.area);
              return <button key={`${s.at}-${i}`} className={s.past ? "past" : ""} onClick={() => { setZoom("day"); setBack(0); setRow(r); setCell([r, s.hour]); }}><em>{s.at}</em><span>{s.text}</span><em>{AREAS[r].name}</em></button>;
            })}
          </div>
        ) : <p className="dim">Nothing in the diary. <Link href="/calendar">Open the calendar</Link></p>}
      </section>

      <Link className="life-jobs" href="/pulse" aria-label="What is running for you">
        <h2>Running for you</h2>
        {life.jobs.length ? life.jobs.map((j) => <div className="life-fact" key={j.label}><span>{j.label}</span><b className={j.bad ? "bad" : ""}>{j.value}</b></div>) : <p className="dim">Nothing has run yet.</p>}
      </Link>
    </div>
  );
}
