"use client";

import { useState } from "react";
import { Archive, Check, Plus } from "lucide-react";
import { mondayOf, addDays, type HabitState } from "@/core/habits";
import { tzDay } from "@/lib/config";
import { useHabits } from "./use-habits";
import "./habits.css";

const WEEKS = 26;
const name = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

function Year({ h, onDay }: { h: HabitState; onDay: (d: string) => void }) {
  const today = tzDay();
  const from = addDays(mondayOf(today), -7 * (WEEKS - 1));
  const done = new Set(h.days);
  return (
    <div className="hbt-year" style={{ ["--weeks" as string]: WEEKS }}>
      {Array.from({ length: WEEKS * 7 }, (_, i) => addDays(from, i)).map((d) => (
        <button key={d} disabled={d > today} className={done.has(d) ? "on" : ""} onClick={() => onDay(d)} aria-label={`${name(d)}, ${done.has(d) ? "done" : "not done"}`} title={name(d)} />
      ))}
    </div>
  );
}

export function HabitsView() {
  const { list, loading, failed, error, tick, add, archive } = useHabits();
  const [text, setText] = useState("");
  const [per, setPer] = useState(7);
  const open = list?.filter((h) => !h.today).length ?? 0;

  return (
    <div className="hbt">
      <header className="hbt-head">
        <h1>{!list ? "Habits" : !list.length ? "Nothing to keep up yet" : open ? `${open} left today` : "All done today"}</h1>
        <form onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await add(text, per)) setText(""); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="Add a habit" aria-label="Habit name" />
          <select value={per} onChange={(e) => setPer(Number(e.target.value))} aria-label="How often">
            <option value={7}>Every day</option>
            {[6, 5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n === 1 ? "Once a week" : `${n} times a week`}</option>)}
          </select>
          <button type="submit" disabled={!text.trim()}><Plus size={16} aria-hidden />Add</button>
        </form>
      </header>
      {error && <p className="hbt-err" role="alert">{error}</p>}
      {loading && <p className="hbt-note">Loading</p>}
      {failed && <p className="hbt-err" role="alert">Habits could not be read. The database did not answer.</p>}
      <ul className="hbt-list">
        {list?.map((h) => (
          <li key={h.id}>
            <button className={`hbt-tick${h.today ? " on" : ""}`} onClick={() => tick(h)} aria-pressed={h.today} aria-label={`${h.name}, today`}><Check strokeWidth={2.4} aria-hidden /></button>
            <div className="hbt-what">
              <b>{h.name}</b>
              <span>{h.perWeek === 7 ? "Every day" : `${h.week} of ${h.perWeek} this week`}{h.atRisk ? ". Today matters." : ""}</span>
            </div>
            <div className="hbt-run"><b>{h.streak}</b><span>{h.unit}{h.streak === 1 ? "" : "s"} in a row</span></div>
            <div className="hbt-run dim"><b>{h.best}</b><span>best</span></div>
            <Year h={h} onDay={(d) => tick(h, d)} />
            <button className="hbt-x" onClick={() => void archive(h.id)} aria-label={`Put ${h.name} away`} title="Put away. Its history is kept."><Archive size={16} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {list && !list.length && <p className="hbt-note">Three is plenty to start with. Tap any past square later to fill in a day you missed logging.</p>}
    </div>
  );
}
