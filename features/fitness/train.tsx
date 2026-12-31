"use client";

import { useMemo, useState } from "react";
import { Check, Minus, Plus, RotateCcw } from "lucide-react";
import { lifts, sayKg, type SetLog } from "@/core/health/lift";
import { KITS } from "@/core/fitness/moves";
import { AIMS, minutesFor, nextDay, nextSet, planOf, setsIn, week, type Setup, type Slot } from "@/core/fitness/plan";
import { GUIDE, standing } from "@/core/fitness/muscles";
import { useRest } from "@/features/health/rest";
import { SetLine } from "@/features/health/set-line";
import { SetSheet } from "@/features/health/set-sheet";
import type { GymState } from "@/features/health/use-gym";
import { Big } from "@/components/kit";
import { sound } from "@/lib/sound";
import type { FitState } from "./use-fit";

const DAYS = [2, 3, 4, 5, 6] as const;
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One exercise of today's: what to do, and a circle to press for each set done. */
function Row({ s, gym, rest }: { s: Slot; gym: GymState; rest: (secs: number) => void }) {
  const next = useMemo(() => nextSet(s, gym.known), [s, gym.known]), done = gym.log.filter((x) => x.lift === s.move.name), last = done.at(-1);
  const [kg, setKg] = useState<number | null>(null), [reps, setReps] = useState<number | null>(null), [open, setOpen] = useState(false);
  const k = kg ?? last?.kg ?? next.kg ?? 0, r = reps ?? last?.reps ?? next.reps, step = s.move.kit === "gym" ? 2.5 : 1, all = Math.max(s.sets, done.length);
  const add = () => {
    const set = { lift: s.move.name, kg: k, reps: r }; if (gym.best(set)) sound.success(); else sound.tick();
    gym.save([...gym.log, { ...set, at: new Date().toISOString() }]); if (done.length + 1 < s.sets) rest(s.rest);
  };
  const undo = () => { const i = gym.log.lastIndexOf(last as SetLog); if (i >= 0) gym.save(gym.log.filter((_, j) => j !== i)); };
  const edit = (label: string, v: number, say: string, set: (n: number) => void, by: number, min: number) => (
    <span className="ft-step" role="group" aria-label={`${label}, ${s.move.name}`}><button type="button" onClick={() => set(Math.max(min, Math.round((v - by) * 100) / 100))} aria-label={`Less ${label}`}><Minus aria-hidden /></button><output>{say}</output><button type="button" onClick={() => set(Math.min(600, Math.round((v + by) * 100) / 100))} aria-label={`More ${label}`}><Plus aria-hidden /></button></span>
  );
  return (
    <li className={`ft-row${done.length >= s.sets ? " done" : ""}`}>
      <div className="ft-row-n"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{s.move.name}</button><small>{next.why}</small></div>
      <div className="ft-row-s">{edit("weight", k, k ? `${k} kg` : s.move.kit === "none" || next.kg === null ? "body" : "0 kg", setKg, step, 0)}{edit(s.move.secs ? "seconds" : "reps", r, `${r}${s.move.secs ? " s" : ` rep${r === 1 ? "" : "s"}`}`, setReps, s.move.secs ? 5 : 1, 1)}</div>
      <div className="ft-dots">
        {Array.from({ length: all }, (_, i) => i < done.length
          ? <span key={i} className="did" title={`${sayKg(done[i].kg)} for ${done[i].reps}`}><Check aria-hidden /></span>
          : i === done.length ? <button key={i} type="button" disabled={!gym.ready} onClick={add} aria-label={`${s.move.name}, set ${i + 1} done`}>{i + 1}</button> : <span key={i}>{i + 1}</span>)}
        {done.length >= s.sets && <button type="button" disabled={!gym.ready} onClick={add} aria-label={`${s.move.name}, one more set`}><Plus aria-hidden /></button>}
        {last && <button type="button" className="un" onClick={undo} aria-label={`Take back the last set of ${s.move.name}`}><RotateCcw aria-hidden /></button>}
      </div>
      {open && <div className="ft-row-how"><p>{s.move.how}</p><p><b>Avoid</b> {s.move.miss}</p></div>}
    </li>
  );
}

export function Train({ gym, fit }: { gym: GymState; fit: FitState }) {
  const { setup } = fit.profile, days = useMemo(() => planOf(setup), [setup]), due = useMemo(() => (gym.today ? nextDay(days, gym.sessions, gym.today) : 0), [days, gym.sessions, gym.today]);
  const [picked, setPicked] = useState<number | null>(null), at = Math.min(picked ?? due, days.length - 1), day = days[at], rest = useRest();
  const plan = useMemo(() => setsIn(days), [days]), now = useMemo(() => (gym.today ? week(gym.sessions, gym.today) : []), [gym.sessions, gym.today]);
  const best = useMemo(() => lifts(gym.sessions).filter((l) => l.best?.kg).slice(0, 6), [gym.sessions]);
  const set = (p: Partial<Setup>) => { setPicked(null); void fit.change({ setup: p }); };
  const names = new Set(day.slots.map((s) => s.move.name)), other = gym.log.some((l) => !names.has(l.lift));
  return (
    <div className="ft-train">
      <div className="ft-ask">
        <label><span>Days a week</span><span className="pick" role="group" aria-label="Days a week">{DAYS.map((n) => <button key={n} type="button" aria-pressed={setup.days === n} onClick={() => set({ days: n })}>{n}</button>)}</span></label>
        <label><span>With</span><span className="pick" role="group" aria-label="With">{KITS.map(([k, n]) => <button key={k} type="button" aria-pressed={setup.kit === k} onClick={() => set({ kit: k })}>{n}</button>)}</span></label>
        <label><span>To</span><span className="pick" role="group" aria-label="To">{AIMS.map(([k, n]) => <button key={k} type="button" aria-pressed={setup.aim === k} onClick={() => set({ aim: k })}>{n}</button>)}</span></label>
      </div>
      <div className="ft-cols">
        <section className="ft-day">
          <nav aria-label="Days of the plan">{days.map((d, i) => <button key={d.name} type="button" aria-pressed={at === i} onClick={() => setPicked(i)}>{d.name}{i === due && <i>next</i>}</button>)}</nav>
          <header><h2>{day.name}</h2><span>{day.slots.length} lifts, about {minutesFor(day)} minutes. Start with five easy minutes and two light sets of the first one.</span></header>
          {rest.bar}
          <ol>{day.slots.map((s) => <Row key={`${at}${s.move.name}`} s={s} gym={gym} rest={rest.start} />)}</ol>
          {gym.state === "failed" && <p className="k-err">Not saved. The sets are only on this page. <button type="button" onClick={gym.retry}>Try again</button></p>}
        </section>
        <div className="ft-side">
          <section>
            <header className="k-h"><h2>Anything else</h2></header>
            <SetLine gym={gym} />
            {(other || !gym.log.length) && <SetSheet gym={gym} />}
          </section>
          <section>
            <header className="k-h"><h2>Your week, by muscle</h2><span>done, and what the plan gives</span></header>
            <ul className="ft-table">{now.filter((x) => plan[x.muscle] || x.sets).map((x) => { const top = Math.max(x.want[1], plan[x.muscle] ?? 0, x.sets); return (
              <li key={x.muscle}><span>{GUIDE[x.muscle].name}</span><i><u style={{ left: `${(x.want[0] / top) * 100}%`, width: `${((x.want[1] - x.want[0]) / top) * 100}%` }} /><b style={{ width: `${(x.sets / top) * 100}%` }} /></i><em>{Math.round(x.sets * 10) / 10}<small> / {Math.round(plan[x.muscle] ?? 0)}</small></em><span className="sr-only">{standing(x.sets, GUIDE[x.muscle].week)}</span></li>); })}</ul>
          </section>
          <section>
            <header className="k-h"><h2>Personal bests</h2>{best.length > 0 && <span>last 200 days</span>}</header>
            {best.length ? <ul className="ft-best">{best.map((l) => <li key={l.name}><span>{l.name}<small>{l.best!.day === gym.today ? "today" : DATE.format(new Date(`${l.best!.day}T00:00:00Z`))}{l.best!.reps ? `, for ${l.best!.reps}` : ""}</small></span><Big v={l.best!.kg} unit="kg" /></li>)}</ul> : <p className="k-note">The first weight you log sets the bar.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
