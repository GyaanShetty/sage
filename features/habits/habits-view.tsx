"use client";

import { useState, type KeyboardEvent } from "react";
import { Archive, Check, Plus } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Rings, type Lit } from "@/components/rings";
import { Standby } from "@/components/standby";
import { mondayOf, addDays, type HabitState } from "@/core/habits";
import { tzDay } from "@/lib/config";
import { lastDays, useHabits } from "./use-habits";
import "./habits.css";

const WEEKS = 26, SHOWN = 28;
const name = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Year({ h, onDay }: { h: HabitState; onDay: (d: string) => void }) {
  const today = tzDay();
  const from = addDays(mondayOf(today), -7 * (WEEKS - 1));
  const done = new Set(h.days);
  // One stop for Tab, then the arrows: a day up or down, a week left or right.
  const [at, setAt] = useState(today);
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = addDays(at, by);
    if (to < from || to > today) return;
    const next = e.currentTarget.querySelector<HTMLElement>(`[data-day="${to}"]`);
    if (next?.offsetParent) { setAt(to); next.focus(); }
  };
  return (
    <div className="hbt-year" style={{ ["--weeks" as string]: WEEKS }} role="group" aria-label={`${h.name}, day by day. Arrow keys move.`} onKeyDown={step}>
      {Array.from({ length: WEEKS * 7 }, (_, i) => addDays(from, i)).map((d) => (
        <button key={d} data-day={d} tabIndex={d === at ? 0 : -1} disabled={d > today} className={done.has(d) ? "on" : ""} onClick={() => { setAt(d); onDay(d); }} aria-label={`${name(d)}, ${done.has(d) ? "done" : "not done"}`} title={name(d)} />
      ))}
    </div>
  );
}

/** Which weekdays things get done on, across everything, over the half year. */
function Weekdays({ list }: { list: HabitState[] }) {
  const today = tzDay();
  const from = addDays(mondayOf(today), -7 * (WEEKS - 1));
  const count = Array<number>(7).fill(0);
  for (const h of list) for (const d of h.days) if (d >= from) count[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7] += 1;
  const most = Math.max(1, ...count);
  const best = count.indexOf(most);
  return (
    <Box title="Which days it happens" n={count.some(Boolean) ? `mostly ${WEEKDAYS[best]}` : null}>
      <div className="hbt-wd">
        {count.map((n, i) => <div key={WEEKDAYS[i]} title={`${n} on ${WEEKDAYS[i]}`}><b>{n}</b><i style={{ height: `${(n / most) * 100}%` }} className={i === best && n ? "top" : ""} /><span>{WEEKDAYS[i]}</span></div>)}
      </div>
    </Box>
  );
}

export function HabitsView() {
  const { list, loading, failed, error, tick, add, archive } = useHabits();
  const [text, setText] = useState("");
  const [per, setPer] = useState(7);
  const [hot, setHot] = useState<number | null>(null);
  const open = list?.filter((h) => !h.today).length ?? 0;
  const days = lastDays(SHOWN), today = days[SHOWN - 1];
  const kept = list?.reduce((a, h) => a + h.days.filter((d) => d >= days[0]).length, 0) ?? 0;
  const risk = list?.filter((h) => h.atRisk).length ?? 0;
  const longest = list?.length ? [...list].sort((a, b) => b.streak - a.streak)[0] : null;

  const form = (
    <form className="hbt-add" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await add(text, per)) setText(""); }}>
      <input className="fld" value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="Add a habit" aria-label="Habit name" />
      <select className="fld" value={per} onChange={(e) => setPer(Number(e.target.value))} aria-label="How often">
        <option value={7}>Every day</option>
        {[6, 5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n === 1 ? "Once a week" : `${n} times a week`}</option>)}
      </select>
      <button className="act go" type="submit" disabled={!text.trim()}><Plus aria-hidden /> Add</button>
    </form>
  );

  return (
    <div className="pg hbt">
      <PageHead
        title={failed ? "Habits could not be read" : loading || !list ? "Reading your habits" : !list.length ? "Nothing to keep up yet" : open ? `${open} left today` : "All done today"}
        facts={list?.length ? [`${kept} kept in four weeks`, risk > 0 && `${risk} ${risk === 1 ? "run ends" : "runs end"} tonight without it`, !!longest?.streak && `Longest going is ${longest.name}, ${longest.streak} ${longest.unit}${longest.streak === 1 ? "" : "s"}`] : []}
      >
        {!!list?.length && form}
      </PageHead>
      {error && <p className="hbt-err" role="alert">{error}</p>}

      {failed ? <Standby sight="orbits" title="The database did not answer">Nothing is lost. This page tries again by itself.</Standby>
        : list && !list.length ? <Standby sight="orbits" title="Pick three, not ten" actions={form}>Something small enough to do on a bad day. A day you missed logging can be filled in later.</Standby>
        : list && (
          <div className="hbt-page">
            <Box title="Last four weeks" n="outside in">
              <Rings
                hot={hot} label={`${list.length - open} of ${list.length} done today. ${kept} kept in the last four weeks.`}
                rings={list.slice(0, 7).map((h) => { const done = new Set(h.days); return days.map((d): Lit => (done.has(d) ? "on" : d === today ? "wait" : "none")); })}
              >
                <b>{list.length - open}/{list.length}</b><span>today</span>
              </Rings>
              <ol className="hbt-key">
                {list.slice(0, 7).map((h, i) => {
                  const n = h.days.filter((d) => d >= days[0]).length;
                  const pct = Math.min(100, Math.round((n / (h.perWeek * 4)) * 100));
                  return <li key={h.id} onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}><span>{h.name}</span><i><u style={{ width: `${pct}%` }} /></i><b>{pct}%</b></li>;
                })}
              </ol>
            </Box>

            <div className="pg-stack">
              <Box title="Every habit" n="press a day to fill it in">
                <ul className="hbt-list">
                  {list.map((h, i) => (
                    <li key={h.id} onPointerEnter={() => setHot(i < 7 ? i : null)} onPointerLeave={() => setHot(null)}>
                      <button className={`hbt-tick${h.today ? " on" : ""}`} onClick={() => tick(h)} aria-pressed={h.today} aria-label={`${h.name}, today`}><Check strokeWidth={2.4} aria-hidden /></button>
                      <div className="hbt-what">
                        <b>{h.name}</b>
                        <span>{h.perWeek === 7 ? "Every day" : `${h.week} of ${h.perWeek} this week`}{h.atRisk ? ". Today matters." : ""}</span>
                      </div>
                      <div className="hbt-run"><b>{h.streak}</b><span>{h.unit}{h.streak === 1 ? "" : "s"} in a row</span></div>
                      <div className="hbt-run dim"><b>{h.best}</b><span>best</span></div>
                      <Year h={h} onDay={(d) => tick(h, d)} />
                      <button className="hbt-x" onClick={() => void archive(h.id)} aria-label={`Put ${h.name} away`} title="Put away. Its history is kept."><Archive aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              </Box>
              <Weekdays list={list} />
            </div>
          </div>
        )}
    </div>
  );
}
