"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, EyeOff, LayoutGrid, Plus, StretchHorizontal } from "lucide-react";
import { TileGuard } from "@/components/tile-guard";
import { Bar, Big } from "@/components/kit";
import type { BoardSummary } from "@/core/board/types";
import type { Sketch } from "@/core/board/starts";
import { SERIES, SERIES_IDS, readSpecId, specId, tidySpec, type Chart, type SeriesId } from "@/core/chart";
import { isChart, moveYours, nameOf, packYours, pinChart, tidyYours, YOURS, type Tile, type TileId, type YourId } from "@/core/home/yours";
import { Drawn } from "@/features/ask/chart-card";
import type { Registers } from "@/core/registers";
import type { State } from "@/core/upkeep";
import { Drawing } from "@/features/board/drawing";
import { FocusDial } from "@/features/focus/focus-bits";
import { lastDays, type useHabits } from "@/features/habits/use-habits";
import { agoSaid } from "@/lib/ago";
import { tzDay } from "@/lib/config";
import { useFeed, type Feed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import "./yours.css";

const post = (url: string, body: object, method = "POST") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; data?: unknown } | null>;
const inDays = (n: number) => (n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
type HabitsOf = ReturnType<typeof useHabits>;

/** What stands in a tile until there is something to draw in it. */
function Wait({ f, none, act }: { f: { loading: boolean; data: unknown }; none: string; act?: ReactNode }) {
  return <p className="k-note yr-none">{f.loading ? "Looking" : f.data === null ? "It did not answer. It is asked again by itself." : <>{none}{act && <><br />{act}</>}</>}</p>;
}

function Money() {
  const b = useFeed<{ status: { totalBudget: number; totalSpent: number; leftToSpend: number } | null }>("/api/budget", { everyMs: 5 * 60_000, scopes: ["expenses", "budget"] });
  const e = useFeed<{ expenses: { id: string; date: string; amount: number; merchant: string }[] }>("/api/expenses", { everyMs: 5 * 60_000, scopes: ["expenses"] }).data?.expenses ?? [];
  const m = useFeed<{ total: number | null; burn: { daily: number } | null; lasts: number | null }>("/api/money", { everyMs: 5 * 60_000, scopes: ["money", "expenses", "assets"] }).data;
  const s = b.data?.status, today = e.filter((x) => tzDay(new Date(x.date)) === tzDay()).reduce((a, x) => a + x.amount, 0);
  if (m && m.total !== null) return (
    <>
      <Big v={`${m.total < 0 ? "-" : ""}${rupees(Math.abs(m.total))}`} /><p className="k-note">in hand{m.burn ? `, going at ${rupees(m.burn.daily)} a day` : today ? `, ${rupees(today)} spent today` : ""}</p>
      {s && <><Bar of={s.totalBudget ? s.totalSpent / s.totalBudget : null} /><p className="k-note">{rupees(Math.abs(s.leftToSpend))} {s.leftToSpend < 0 ? "over this month's plan" : "left of this month's plan"}</p></>}
      <ul>{e.slice(0, 2).map((x) => <li key={x.id}><span>{x.merchant}</span><b>{rupees(x.amount)}</b></li>)}</ul>
    </>
  );
  if (!s) return <Wait f={b} none="No budget for this month." act={<Link href="/budget">Set one</Link>} />;
  return (
    <>
      <Big v={rupees(Math.abs(s.leftToSpend))} /><p className="k-note">{s.leftToSpend < 0 ? "over" : "left"} this month{today ? `, ${rupees(today)} spent today` : ""}</p>
      <Bar of={s.totalBudget ? s.totalSpent / s.totalBudget : null} />
      <ul>{e.slice(0, 2).map((x) => <li key={x.id}><span>{x.merchant}</span><b>{rupees(x.amount)}</b></li>)}</ul>
    </>
  );
}

function Habits({ habits: h }: { habits: HabitsOf }) {
  const days = lastDays(7);
  if (!h.list?.length) return <Wait f={{ loading: h.loading, data: h.failed ? null : 1 }} none="No habits yet." act={<Link href="/habits">Add one</Link>} />;
  return (
    <>
      <ul className="yr-hb">{[...h.list].sort((a, b) => Number(a.today) - Number(b.today)).slice(0, 5).map((x) => (
        <li key={x.id}><button className="yr-tick" aria-pressed={x.today} onClick={() => h.tick(x)} aria-label={`${x.name}, today`}><Check aria-hidden /></button><span>{x.name}</span><i aria-hidden>{days.map((d) => <u key={d} className={x.days.includes(d) ? "on" : ""} />)}</i></li>
      ))}</ul>
      {h.error && <p className="k-err" role="alert">{h.error}</p>}
    </>
  );
}

function Coming() {
  const r = useFeed<Registers>("/api/registers", { everyMs: 15 * 60_000, scopes: ["assets", "products"] });
  const x = useFeed<{ countdown: { exam: { name?: string; title?: string; subject?: string }; days: number } | null }>("/api/exam", { everyMs: 30 * 60_000, scopes: ["exam"] }).data?.countdown;
  const p = useFeed<State[]>("/api/upkeep?side=people", { everyMs: 10 * 60_000, scopes: ["people"] }).data ?? [];
  const rows = [
    ...(r.data?.vault?.dates ?? []).map((d) => ({ k: `${d.name}${d.what}`, name: `${d.name} ${d.what}`, days: d.days, amount: d.amount })),
    ...(x ? [{ k: "exam", name: x.exam.name ?? x.exam.title ?? x.exam.subject ?? "Exam", days: x.days, amount: undefined }] : []),
    ...p.filter((s) => s.cake !== null && s.cake <= 45).map((s) => ({ k: `b${s.id}`, name: `${s.name}'s birthday`, days: s.cake!, amount: undefined })),
  ].sort((a, b) => a.days - b.days);
  if (!rows.length) return <Wait f={r} none="Nothing with a date on it." act={<Link href="/assets?add=1">Add something</Link>} />;
  return <ul>{rows.slice(0, 5).map((d) => <li key={d.k}><span>{d.name}{d.amount ? <small>{rupees(d.amount)}</small> : null}</span><b className={d.days < 0 ? "dn" : d.days <= 7 ? "hot" : ""}>{inDays(d.days)}</b></li>)}</ul>;
}

function Round({ side }: { side: "people" | "house" }) {
  const f = useFeed<State[]>(`/api/upkeep?side=${side}`, { everyMs: 10 * 60_000, scopes: [side] });
  const [gone, setGone] = useState<string[]>([]), [err, setErr] = useState("");
  const rows = (f.data ?? []).filter((s) => !s.over && s.left !== null && !gone.includes(s.id)), word = side === "people" ? "Spoke" : "Done";
  const mark = async (s: State) => {
    setGone((g) => [...g, s.id]); setErr(""); sound.tick();
    const r = await post(`/api/upkeep?side=${side}`, { action: "mark", id: s.id, on: true });
    if (r?.ok) { notifyDataChanged(side); setTimeout(() => setGone((g) => g.filter((x) => x !== s.id)), 1500); } else { setGone((g) => g.filter((x) => x !== s.id)); setErr(`${s.name} was not saved. Try again.`); }
  };
  if (!rows.length) return <Wait f={f} none={f.data?.length ? "All in hand." : side === "people" ? "Nobody here yet." : "No jobs yet."} act={f.data?.length ? undefined : <Link href={`/${side}`}>{side === "people" ? "Add someone" : "Add a job"}</Link>} />;
  return (
    <>
      <ul className="yr-do">{rows.slice(0, 4).map((s) => <li key={s.id}><span>{s.name}<small className={s.left! < 0 ? "dn" : ""}>{inDays(s.left!)}</small></span><button className="act" onClick={() => void mark(s)} aria-label={`${word}: ${s.name}`}>{word}</button></li>)}</ul>
      {err && <p className="k-err" role="alert">{err}</p>}
    </>
  );
}

interface Subject { id: string; name: string; targetHoursPerWeek?: number }
function Study() {
  const f = useFeed<{ subjects: Subject[]; sessions: { subjectId: string; at: string; minutes: number }[] }>("/api/study", { everyMs: 10 * 60_000, scopes: ["study"] });
  if (!f.data?.subjects.length) return <Wait f={f} none="No subjects yet." act={<Link href="/study">Add one</Link>} />;
  const back = (new Date(`${tzDay()}T00:00:00Z`).getUTCDay() + 6) % 7, week = lastDays(back + 1)[0];
  const did = f.data.sessions.filter((s) => s.at && tzDay(new Date(s.at)) >= week), sum = (id?: string) => did.filter((s) => !id || s.subjectId === id).reduce((a, s) => a + s.minutes, 0) / 60;
  return (
    <>
      <Big v={sum().toFixed(1)} unit="h" /><p className="k-note">studied this week</p>
      <ul className="yr-bars">{f.data.subjects.slice(0, 3).map((s) => <li key={s.id}><span>{s.name}</span><b>{sum(s.id).toFixed(1)}{s.targetHoursPerWeek ? ` of ${s.targetHoursPerWeek} h` : " h"}</b>{s.targetHoursPerWeek ? <Bar of={sum(s.id) / s.targetHoursPerWeek} /> : null}</li>)}</ul>
    </>
  );
}

function Recall() {
  const c = useFeed<{ cards: { front?: string; question?: string }[]; total: number }>("/api/review", { everyMs: 15 * 60_000 });
  const s = useFeed<Registers>("/api/registers", { everyMs: 15 * 60_000, scopes: ["school"] }).data?.school;
  if (!c.data) return <Wait f={c} none="" />;
  const n = c.data.cards.length;
  return (
    <>
      <Big v={n} /><p className="k-note">{n === 1 ? "card" : "cards"} due{c.data.total ? ` of ${c.data.total}` : ""}</p>
      <ul>
        {s && s.due > 0 && <li><Link href="/learn">{s.due} lessons slipping</Link></li>}
        {s?.next && <li><Link href={`/learn?l=${s.next.id}`}>{s.next.title}</Link></li>}
      </ul>
    </>
  );
}

function Notes() {
  const f = useFeed<{ id: string; title: string; kind: string; updatedAt: string }[]>("/api/note", { everyMs: 10 * 60_000, scopes: ["notes"] });
  const [text, setText] = useState(""), [err, setErr] = useState("");
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim(); if (!t) return;
    const r = await post("/api/note", { title: t.slice(0, 80), content: t });
    setErr(r?.ok ? "" : "Not saved. Try again."); if (r?.ok) { setText(""); sound.tick(); notifyDataChanged("notes"); }
  };
  return (
    <>
      <form onSubmit={add} className="yr-add"><input className="fld" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write one down" aria-label="Write a note" maxLength={2000} /><button className="act icon" disabled={!text.trim()} aria-label="Save the note"><Plus aria-hidden /></button></form>
      {err && <p className="k-err" role="alert">{err}</p>}
      {f.data?.length ? <ul>{f.data.slice(0, 4).map((n) => <li key={n.id}><Link href={`/workspace?tab=${n.kind === "journal" ? "journal" : "notes"}`}>{n.title}</Link><small>{agoSaid(/Z|[+-]\d\d:/.test(n.updatedAt) ? n.updatedAt : `${n.updatedAt}Z`)}</small></li>)}</ul> : <Wait f={f} none="Nothing written yet." />}
    </>
  );
}

function Mail() {
  const f = useFeed<{ id: string; from: string; subject: string }[]>("/api/mail?account=gmail&view=unread", { everyMs: 5 * 60_000, pick: (j) => { const d = (j as { data?: unknown })?.data, l = Array.isArray(d) ? d : (d as { messages?: unknown })?.messages; return Array.isArray(l) ? l : null; } });
  if (!f.data) return <p className="k-note yr-none">{f.loading ? "Opening the inbox" : <>Signed out of Gmail.<br /><Link href="/settings">Connect it</Link></>}</p>;
  if (!f.data.length) return <p className="k-note yr-none">Nothing unread.</p>;
  return <ul className="yr-ml">{f.data.slice(0, 4).map((m) => <li key={m.id}><Link href="/mail"><b>{m.from.replace(/<.*>/, "").replace(/"/g, "").trim() || m.from}</b><span>{m.subject || "No subject"}</span></Link></li>)}</ul>;
}

function Products() {
  const f = useFeed<Registers>("/api/registers", { everyMs: 15 * 60_000, scopes: ["assets", "products"] }), list = f.data?.products ?? [];
  if (!list.length) return <Wait f={f} none="No products yet." act={<Link href="/products?add=1">Add one</Link>} />;
  return <ul>{list.slice(0, 4).map((p) => <li key={p.id}><Link href={`/products?p=${p.id}`}>{p.name}</Link><small className={p.flags[0]?.late ? "dn" : ""}>{p.flags[0]?.text ?? "All well"}</small></li>)}</ul>;
}

function Boards() {
  const f = useFeed<(BoardSummary & { sketch: Sketch | null })[]>("/api/board?drawn=3", { everyMs: 15 * 60_000 });
  if (!f.data?.length) return <Wait f={f} none="No boards yet." act={<Link href="/board">Start one</Link>} />;
  const [last, ...rest] = f.data;
  return <><Link href={`/board/${last.id}`} className="yr-bd"><Drawing of={last.sketch} /><span>{last.title}</span></Link><ul>{rest.slice(0, 1).map((b) => <li key={b.id}><Link href={`/board/${b.id}`}>{b.title}</Link><small>{agoSaid(b.updatedAt)}</small></li>)}</ul></>;
}

function Code() {
  const f = useFeed<{ daily: { title: string; difficulty: string } | null; stats: { solved: { all: number }; streak: number; todaySolved: number; calendar: Record<string, number> } | null }>("/api/leetcode", { everyMs: 10 * 60_000 });
  const s = f.data?.stats, d = f.data?.daily;
  if (!s && !d) return <Wait f={{ loading: f.loading, data: null }} none="" />;
  return (
    <>
      {s && <><Big v={s.solved.all} /><p className="k-note">solved, {s.todaySolved ? `${s.todaySolved} today` : "none today"}</p><span className="yr-heat" aria-hidden>{lastDays(56).map((x) => <i key={x} className={s.calendar[x] ? "on" : ""} />)}</span></>}
      {d && <ul><li><Link href="/code">{d.title}</Link><small>{d.difficulty}</small></li></ul>}
    </>
  );
}

const VIEW: Record<YourId, ComponentType<{ habits: HabitsOf }>> = {
  money: Money, habits: Habits, focus: FocusDial, coming: Coming, people: () => <Round side="people" />, house: () => <Round side="house" />,
  study: Study, recall: Recall, notes: Notes, mail: Mail, products: Products, boards: Boards, code: Code,
};

/** A chart he asked for, and kept. */
function Pinned({ id }: { id: string }) {
  const f = useFeed<Chart>(`/api/chart?id=${encodeURIComponent(id)}`, { everyMs: 15 * 60_000, scopes: ["health", "expenses", "tasks", "habits", "study"] });
  return f.data ? <div className="yr-ch"><Drawn chart={f.data} height={132} /></div> : <Wait f={f} none="" />;
}

/** Everything that is his, in one joined block that he can rearrange. */
export function Yours({ habits }: { habits: HabitsOf }) {
  const box = useRef<HTMLElement>(null), [cols, setCols] = useState(4), [near, setNear] = useState(false);
  const saved: Feed<Tile[]> = useFeed<Tile[]>("/api/home/yours", { scopes: ["yours"] }), [mine, setMine] = useState<Tile[] | null>(null);
  const [edit, setEdit] = useState(false), [err, setErr] = useState("");
  const tiles = mine ?? tidyYours(saved.data), off = tiles.filter((t) => t.hidden);

  useEffect(() => {
    const el = box.current; if (!el) return;
    const size = new ResizeObserver(([e]) => { const w = e.contentRect.width; setCols(w >= 1080 ? 4 : w >= 800 ? 3 : w >= 540 ? 2 : 1); });
    // A dozen readings are not asked for until somebody is close to seeing them.
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); seen.disconnect(); } }, { rootMargin: "600px" });
    size.observe(el); seen.observe(el);
    return () => { size.disconnect(); seen.disconnect(); };
  }, []);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const put = (next: Tile[]) => {
    setMine(next); sound.tick(); clearTimeout(timer.current);
    timer.current = setTimeout(async () => { timer.current = undefined; const r = await post("/api/home/yours", { tiles: next }, "PUT"); setErr(r?.ok ? "" : "The arrangement was not saved. Move something to try again."); }, 500);
  };
  // Pinned from an answer while this page is open: the saved arrangement has it, and this copy doesn't.
  useEffect(() => { if (saved.data && !timer.current) setMine(null); }, [saved.data]);
  const change = (id: TileId, by: Partial<Tile>) => put(tiles.map((t) => (t.id === id ? { ...t, ...by } : t)));

  return (
    <section className={`yr${edit ? " edit" : ""}`} ref={box} aria-label="Yours">
      <header className="yr-top"><h2>Yours</h2>{err && <p className="k-err" role="alert">{err}</p>}<button className={`act${edit ? " on" : ""}`} aria-pressed={edit} onClick={() => setEdit(!edit)} disabled={saved.loading}><LayoutGrid aria-hidden /> {edit ? "Finished" : "Arrange"}</button></header>
      <div className="yr-g" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {packYours(tiles, cols).map(({ id, span }) => {
          const chart = isChart(id) ? readSpecId(id) : null, View = isChart(id) ? null : VIEW[id], y = { name: nameOf(id), href: chart ? SERIES[chart.series].href : YOURS.find((x) => x.id === id)!.href }, t = tiles.find((x) => x.id === id)!;
          return (
            <section key={id} style={{ gridColumn: `span ${span}` }} aria-label={y.name}>
              <header><h3>{y.name}</h3>
                {edit ? (
                  <span className="yr-ed">
                    <button onClick={() => put(moveYours(tiles, id, -1))} aria-label={`${y.name} earlier`} title="Earlier"><ArrowLeft aria-hidden /></button>
                    <button onClick={() => put(moveYours(tiles, id, 1))} aria-label={`${y.name} later`} title="Later"><ArrowRight aria-hidden /></button>
                    <button onClick={() => change(id, { wide: !t.wide })} aria-pressed={t.wide} aria-label={`${y.name} wide`} title="Wide"><StretchHorizontal aria-hidden /></button>
                    <button onClick={() => (chart ? put(tiles.filter((x) => x.id !== id)) : change(id, { hidden: true }))} aria-label={chart ? `Take down ${y.name}` : `Hide ${y.name}`} title={chart ? "Take down" : "Hide"}><EyeOff aria-hidden /></button>
                  </span>
                ) : <Link href={y.href} aria-label={`Open ${y.name}`}><ArrowUpRight aria-hidden /></Link>}
              </header>
              <div className="yr-in">{near && <TileGuard name={y.name} bare>{View ? <View habits={habits} /> : <Pinned id={id} />}</TileGuard>}</div>
            </section>
          );
        })}
      </div>
      {edit && <footer className="yr-off">
        <select className="fld" value="" aria-label="Add a chart" onChange={(e) => { const s = tidySpec({ series: e.target.value as SeriesId, days: 30, by: "day" }); if (s) put(pinChart(tiles, specId(s))); }}><option value="">Add a chart of</option>{SERIES_IDS.map((s) => <option key={s} value={s}>{SERIES[s].name}</option>)}</select>
        {off.length > 0 && <span className="k-note">Put back</span>}{off.map((t) => <button key={t.id} className="act" onClick={() => change(t.id, { hidden: false })}><Plus aria-hidden /> {nameOf(t.id)}</button>)}</footer>}
    </section>
  );
}
