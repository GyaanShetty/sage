"use client";

import To from "next/link";
import { SayBox } from "@/features/add/say-box";
import { useMemo, useState } from "react";
import { Bike, Dumbbell, Footprints, Plus, RefreshCw, Send, Smartphone, Target, Trash2, Waves } from "lucide-react";
import { Bar, Big, Scenery, Stat, Timeline, Trend, type Dot, type Node } from "@/components/kit";
import { Box } from "@/components/page";
import { Standby } from "@/components/standby";
import { lifts, sayWorked, worked, MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import { TZ } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { Body } from "./body";
import { SetLine } from "./set-line";
import { SetSheet } from "./set-sheet";
import { useGym, type GymState } from "./use-gym";
import "./health.css";
import { PhoneLink } from "@/features/fitness/links";
import { ProgressPanel } from "./components/progress-panel";
import { ReadinessPanel } from "./components/readiness-panel";
import { TrainingPanel } from "./components/training-panel";

interface Day {
  day: string;
  steps: number | null; sleepHours: number | null; activeKcal: number | null;
  restingHr: number | null; distanceKm: number | null; weightKg: number | null; waterMl: number | null;
}
interface Workout { id: string; type: string; minutes: number; intensity: string; kcal: number | null; note?: string | null; day: string; source: "manual" | "hevy" }
interface Goals { steps: number; sleepHours: number; activeKcal: number; waterMl: number; workoutsPerWeek: number }
interface Corr { r: number; n: number }
interface Data {
  today: Day | null; series: Day[]; workouts: Workout[]; goals: Goals;
  workoutsThisWeek: number; streak: number;
  averages: { steps: number | null; sleepHours: number | null; activeKcal: number | null; restingHr: number | null; weightKg: number | null };
  sleepDebt: number;
  correlations: { sleepVsSolved: Corr | null; stepsVsSolved: Corr | null };
}

const WORKOUT_TYPES = ["Run", "Gym", "Walk", "Cycle", "Swim", "Yoga", "Sport", "Other"];
/** The calendar day where they live, which is how the server files them. */
const LOCAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const n0 = (v: number | null | undefined) => (v == null ? "–" : Math.round(v).toLocaleString("en-IN"));
const n1 = (v: number | null | undefined) => (v == null ? "–" : v.toFixed(1));

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function HealthView() {
  const feed = useFeed<Data>("/api/health?days=30", { everyMs: 10 * 60_000, scopes: ["health"] });
  const gym = useGym();
  const [gone, setGone] = useState<string[]>([]);
  const d = useMemo(() => (feed.data ? { ...feed.data, workouts: feed.data.workouts.filter((w) => !gone.includes(w.id)) } : null), [feed.data, gone]);
  const loadError = feed.failed && !d ? "Couldn't reach your health data." : null;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);
  const [wo, setWo] = useState({ type: "Run", minutes: "", intensity: "moderate", kcal: "" });
  const [manual, setManual] = useState({ steps: "", sleepHours: "", activeKcal: "", restingHr: "", weightKg: "" });
  const [editGoals, setEditGoals] = useState(false);
  const [goalDraft, setGoalDraft] = useState<Goals | null>(null);
  const [coachQ, setCoachQ] = useState("");
  const [coachA, setCoachA] = useState<string | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true); setNote(null);
    const j = await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!j?.ok) setNote("That did not save. Try it again.");
    else notifyDataChanged("health");
    return Boolean(j?.ok);
  };

  const addWorkout = async () => {
    if (!wo.minutes) return;
    const ok = await post({ entry: "workout", type: wo.type, minutes: Number(wo.minutes), intensity: wo.intensity, kcal: wo.kcal ? Number(wo.kcal) : null });
    if (ok) setWo({ type: "Run", minutes: "", intensity: "moderate", kcal: "" });
  };
  const delWorkout = async (id: string) => {
    setGone((x) => [...x, id]); setNote(null);
    const j = await fetch(`/api/health?id=${id}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    if (j?.ok) notifyDataChanged("health");
    else { setGone((x) => x.filter((y) => y !== id)); setNote("That was not removed. Try it again."); }
  };
  const logManual = async () => {
    const body: Record<string, number> = {};
    for (const [k, v] of Object.entries(manual)) if (v !== "") body[k] = Number(v);
    if (!Object.keys(body).length) return;
    if (await post(body)) setManual({ steps: "", sleepHours: "", activeKcal: "", restingHr: "", weightKg: "" });
  };
  const askCoach = async (q?: string) => {
    setCoachBusy(true); setCoachA(null);
    const j = await fetch("/api/health/coach", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: q ?? coachQ }),
    }).then((r) => r.json()).catch(() => null);
    setCoachA(j?.data?.answer ?? "Couldn't reach the coach just now.");
    setCoachBusy(false);
  };
  const saveGoals = async () => {
    if (!goalDraft) return;
    if (await post({ entry: "goals", ...goalDraft })) setEditGoals(false);
  };

  const g = d?.goals, t = d?.today, avg = d?.averages;
  const against = (v: number | null | undefined, mean: number | null | undefined, up = true) => {
    if (v == null || !mean) return null;
    const by = Math.round(((v - mean) / mean) * 100);
    return Math.abs(by) < 3 ? null : { good: up ? by > 0 : by < 0, text: `${by > 0 ? "+" : "−"}${Math.abs(by)}%` };
  };
  const did = new Set(gym.log.map((s) => s.lift));
  const headline = !d ? (loadError ? "Your health data could not be read" : "Reading your body") : t?.steps == null && t?.sleepHours == null ? (did.size ? `${did.size === 1 ? [...did][0] : `${did.size} lifts`}, ${gym.log.length} set${gym.log.length === 1 ? "" : "s"}` : "Nothing in for today yet") : [t?.steps != null && `${n0(t.steps)} steps`, t?.sleepHours != null && `${n1(t.sleepHours)} h slept`].filter(Boolean).join(", ");

  return (
    <div className="k-page hlt">
      <Scenery plate="runner">
        <div>
          <h1 className="k-h1">{headline}</h1>
          <p className="k-sub">{d ? [!!d.streak && `${d.streak} days running at your step goal`, d.sleepDebt > 0.5 && `${n1(d.sleepDebt)} h of sleep owed`].filter(Boolean).join(", ") || "Steps, sleep and training, in one place." : ""}</p>
        </div>
        <div className="hlt-act">
          <button onClick={() => setPhone((x) => !x)} className={`act${phone ? " on" : ""}`} aria-expanded={phone}><Smartphone aria-hidden /> Connect my phone</button>
          <button onClick={() => { setGoalDraft(d?.goals ?? null); setEditGoals((x) => !x); }} disabled={!d} className={`act${editGoals ? " on" : ""}`} aria-expanded={editGoals}><Target aria-hidden /> Goals</button>
          <button className="act" onClick={() => void post({ waterMl: 250 })} disabled={busy}><Plus aria-hidden /> 250 ml water</button>
          <button className="act" onClick={() => void post({ waterMl: 500 })} disabled={busy}><Plus aria-hidden /> 500 ml</button>
          {note && <span className="hlt-say" role="alert">{note}</span>}
        </div>
      </Scenery>

      {phone && <PhoneLink />}
      {editGoals && goalDraft && (
        <Box title="What counts as a good day">
          <form className="hlt-form" onSubmit={(e) => { e.preventDefault(); void saveGoals(); }}>
            {([["steps", "Steps a day"], ["sleepHours", "Hours of sleep"], ["activeKcal", "Active kcal"], ["waterMl", "Water, ml"], ["workoutsPerWeek", "Workouts a week"]] as const).map(([k, label]) => (
              <label key={k}><span>{label}</span><input className="fld" type="number" min={0} step="any" value={goalDraft[k]} onChange={(e) => setGoalDraft({ ...goalDraft, [k]: Number(e.target.value) })} /></label>
            ))}
            <button className="act go" disabled={busy}>Save goals</button>
          </form>
        </Box>
      )}

      {!d && <Standby sight="gyro" title={loadError ? "The database did not answer" : "One moment"} actions={loadError && <button className="act go" onClick={() => window.location.reload()}><RefreshCw aria-hidden /> Try again</button>}>{loadError ?? "Thirty days of steps, sleep and training."}</Standby>}

      {d && g && (
        <>
          <div className="k-stats">
            <Stat label="Steps" v={t?.steps == null ? null : n0(t.steps)} note={`of ${n0(g.steps)}`} change={against(t?.steps, avg?.steps)}><Bar of={t?.steps == null ? null : t.steps / g.steps} /></Stat>
            <Stat label="Sleep" v={t?.sleepHours == null ? null : n1(t.sleepHours)} unit="h" note={`of ${g.sleepHours} h`} change={against(t?.sleepHours, avg?.sleepHours)}><Bar of={t?.sleepHours == null ? null : t.sleepHours / g.sleepHours} /></Stat>
            <Stat label="Active" v={t?.activeKcal == null ? null : n0(t.activeKcal)} unit="kcal" note={`of ${n0(g.activeKcal)}`} change={against(t?.activeKcal, avg?.activeKcal)}><Bar of={t?.activeKcal == null ? null : t.activeKcal / g.activeKcal} /></Stat>
            <Stat label="Water" v={t?.waterMl == null ? null : (t.waterMl / 1000).toFixed(2)} unit="l" note={`of ${g.waterMl / 1000} l`}><Bar of={t?.waterMl == null ? null : t.waterMl / g.waterMl} /></Stat>
            <Stat label="Resting heart" v={t?.restingHr == null ? null : n0(t.restingHr)} unit="bpm" note={avg?.restingHr ? `${n0(avg.restingHr)} on average` : "none in yet"} change={against(t?.restingHr, avg?.restingHr, false)} />
          </div>

          <div className="hlt-gym">
            <Muscles gym={gym} />
            <section className="k-card">
              <header className="k-h"><h2>Today&apos;s sets</h2><To href="/fitness?see=train">Your plan</To>{gym.log.length > 0 && <span>{Math.round(gym.log.reduce((a, s) => a + s.kg * s.reps, 0)).toLocaleString("en-IN")} kg moved</span>}</header>
              <SetLine gym={gym} />
              <SetSheet gym={gym} />
            </section>
            <div className="k-stack">
              <Week workouts={d.workouts} today={gym.today} goal={g.workoutsPerWeek} done={d.workoutsThisWeek} />
              <Bests gym={gym} />
            </div>
          </div>

          <div className="hlt-two">
            <section className="k-card"><header className="k-h"><h2>Steps</h2><span>{avg?.steps == null ? "none in yet" : `${n0(avg.steps)} a day, over 30`}</span></header><Trend bars dots={daily(d.series, (x) => x.steps)} target={{ v: g.steps, text: `Goal ${n0(g.steps)}` }} label="Steps each day" say={(v) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : n0(v))} height={210} /></section>
            <section className="k-card"><header className="k-h"><h2>Sleep</h2><span>{avg?.sleepHours == null ? "none in yet" : `${n1(avg.sleepHours)} h a night, over 30`}</span></header><Trend dots={daily(d.series, (x) => x.sleepHours)} target={{ v: g.sleepHours, text: `Goal ${g.sleepHours} h` }} label="Sleep each night" say={(v) => `${n1(v)} h`} low={(v) => v < 6} height={210} />{d.series.some((x) => x.sleepHours != null && x.sleepHours < 6) && <p className="hlt-low"><i aria-hidden /> under six hours</p>}</section>
          </div>

          <Sessions workouts={d.workouts} />

          <div className="hlt-two"><ReadinessPanel /><TrainingPanel /></div>
          <ProgressPanel />

          <div className="hlt-two">
            <Box title="Log a workout" n="anything that isn't sets">
              <form className="hlt-form" onSubmit={(e) => { e.preventDefault(); void addWorkout(); }}>
                <label><span>What</span><select className="fld" value={wo.type} onChange={(e) => setWo({ ...wo, type: e.target.value })}>{WORKOUT_TYPES.map((x) => <option key={x}>{x}</option>)}</select></label>
                <label><span>Minutes</span><input className="fld" type="number" min={1} value={wo.minutes} onChange={(e) => setWo({ ...wo, minutes: e.target.value })} /></label>
                <label><span>How hard</span><select className="fld" value={wo.intensity} onChange={(e) => setWo({ ...wo, intensity: e.target.value })}><option value="easy">Easy</option><option value="moderate">Moderate</option><option value="hard">Hard</option></select></label>
                <label><span>Kcal, if you know</span><input className="fld" type="number" min={0} value={wo.kcal} onChange={(e) => setWo({ ...wo, kcal: e.target.value })} /></label>
                <button className="act go" disabled={busy || !wo.minutes}><Plus aria-hidden /> Log it</button>
              </form>
              {d.workouts.length > 0 ? (
                <table className="hlt-tab hlt-wo"><tbody>
                  {d.workouts.slice(0, 7).map((w) => (
                    <tr key={w.id}>
                      <td><i className={w.intensity} title={w.intensity} />{w.type}{w.source === "hevy" && <em>Hevy</em>}</td>
                      <td className="n">{w.minutes ? `${w.minutes} min` : "–"}</td><td className="n">{DAY.format(new Date(`${w.day}T00:00:00Z`))}</td>
                      {/* No delete on imported sessions: the next sync would put it straight back. */}
                      <td className="n">{w.source === "manual" && <button onClick={() => void delWorkout(w.id)} aria-label={`Remove ${w.type} on ${w.day}`} title="Remove"><Trash2 aria-hidden /></button>}</td>
                    </tr>
                  ))}
                </tbody></table>
              ) : <p className="hlt-note">Nothing logged yet.</p>}
            </Box>
            <div className="k-stack">
              <Box title="Log today by hand" n="fill in any of them">
                <SayBox form="body" place="Slept 7 hours, 9,200 steps, 68 kg, or a photo of your watch" onFill={([i]) => setManual((was) => ({ ...was, ...Object.fromEntries(Object.entries(i.values).filter(([k]) => k in was).map(([k, x]) => [k, String(x)])) }))} />
                <form className="hlt-form" onSubmit={(e) => { e.preventDefault(); void logManual(); }}>
                  {([["steps", "Steps"], ["sleepHours", "Hours slept"], ["activeKcal", "Active kcal"], ["restingHr", "Resting heart"], ["weightKg", "Weight, kg"]] as const).map(([k, label]) => (
                    <label key={k}><span>{label}</span><input className="fld" type="number" min={0} step="any" value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} /></label>
                  ))}
                  <button className="act go" disabled={busy || !Object.values(manual).some(Boolean)}><Plus aria-hidden /> Record</button>
                </form>
              </Box>
              <Box title="Ask the coach" n="reads the numbers above">
                <form className="hlt-ask" onSubmit={(e) => { e.preventDefault(); if (coachQ.trim()) void askCoach(); }}>
                  <input className="fld" value={coachQ} onChange={(e) => setCoachQ(e.target.value)} placeholder="Am I sleeping enough?" aria-label="Ask the coach" />
                  <button className="act go icon" disabled={coachBusy || !coachQ.trim()} aria-label="Ask">{coachBusy ? <i className="spin-b" /> : <Send aria-hidden />}</button>
                  <button type="button" className="act" disabled={coachBusy} onClick={() => void askCoach("Give me my weekly health read and the one thing to fix")}>{coachBusy ? "Thinking" : "Read my week"}</button>
                </form>
                {coachA && <p className="hlt-answer">{coachA}</p>}
              </Box>
              <Box title="Does it show in your work?" n="against problems solved">
                {d.correlations.sleepVsSolved || d.correlations.stepsVsSolved ? (
                  <ul className="hlt-corr">
                    {d.correlations.sleepVsSolved && <Link label="Sleep" c={d.correlations.sleepVsSolved} />}
                    {d.correlations.stepsVsSolved && <Link label="Steps" c={d.correlations.stepsVsSolved} />}
                  </ul>
                ) : <p className="hlt-note">It takes a few days that have both a reading and a solved problem before this means anything.</p>}
              </Box>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const SPANS = [["Today", 0], ["Last 7", 6], ["Last 30", 29]] as const;
const before = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

const MAIN: Muscle[] = ["chest", "upper-back", "deltoids", "quadriceps", "hamstring", "gluteal", "biceps", "triceps", "abs"];
function Muscles({ gym }: { gym: GymState }) {
  const [span, setSpan] = useState<number | null>(null), at = span ?? (gym.log.length ? 0 : 1);
  const lit = useMemo(() => (gym.today ? worked(gym.sessions.filter((s) => s.day >= before(gym.today, SPANS[at][1]))) : {}), [gym.sessions, gym.today, at]);
  const say = sayWorked(lit, 5);
  const missed = useMemo(() => {
    if (!gym.today) return [];
    const week = worked(gym.sessions.filter((s) => s.day >= before(gym.today, 6))), month = worked(gym.sessions.filter((s) => s.day >= before(gym.today, 29)));
    return MAIN.filter((m) => month[m] && !week[m]).map((m) => MUSCLE_NAMES[m]);
  }, [gym.sessions, gym.today]);
  return (
    <section className="k-card hlt-fig">
      <header className="k-h"><h2>What you worked</h2><div className="pick" role="group" aria-label="Over">{SPANS.map(([name], i) => <button key={name} aria-pressed={at === i} onClick={() => setSpan(i)}>{name}</button>)}</div></header>
      <Body worked={lit} say={say} />
      <p className="k-note">{say || (at ? "Nothing trained in that stretch." : "Nothing trained yet today.")}</p>
      {missed.length > 0 && <p className="k-note">Not in seven days: {missed.join(", ")}.</p>}
    </section>
  );
}

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function Week({ workouts, today, goal, done }: { workouts: Workout[]; today: string; goal: number; done: number }) {
  if (!today) return null;
  const from = before(today, (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7);
  return (
    <section className="k-card">
      <header className="k-h"><h2>This week</h2><span>{done} of {goal} in the last 7 days</span></header>
      <ol className="hlt-week">
        {DOW.map((name, i) => {
          const day = before(from, -i), w = workouts.filter((x) => x.day === day);
          return <li key={name} className={`${w.length ? "did" : ""}${day === today ? " now" : ""}${day > today ? " ahead" : ""}`} title={w.map((x) => x.type).join(", ")}><span>{name}</span><i>{Number(day.slice(8))}</i><small>{w[0]?.type.split(" ")[0] ?? ""}</small></li>;
        })}
      </ol>
    </section>
  );
}

function Bests({ gym }: { gym: GymState }) {
  const list = useMemo(() => lifts(gym.sessions).filter((l) => l.best?.kg).slice(0, 5), [gym.sessions]);
  return (
    <section className="k-card">
      <header className="k-h"><h2>Personal bests</h2>{list.length > 0 && <span>last 200 days</span>}</header>
      {list.length ? <ul className="hlt-best">{list.map((l) => <li key={l.name}><span>{l.name}<small>{l.best!.day === gym.today ? "today" : DAY.format(new Date(`${l.best!.day}T00:00:00Z`))}{l.best!.reps ? `, for ${l.best!.reps}` : ""}</small></span><Big v={l.best!.kg} unit="kg" /></li>)}</ul>
        : <p className="k-note">The first weight you log sets the bar, and everything after is measured against it.</p>}
    </section>
  );
}

/** A month of training along one line. */
function Sessions({ workouts }: { workouts: Workout[] }) {
  const days = 30, end = Date.parse(`${LOCAL_DAY.format(new Date())}T00:00:00Z`), start = end - (days - 1) * 86_400_000;
  const x = (day: string) => (Date.parse(`${day}T00:00:00Z`) - start) / ((days - 1) * 86_400_000);
  const icon = (t: string) => (/run|walk|hike/i.test(t) ? <Footprints /> : /cycl|bike/i.test(t) ? <Bike /> : /swim/i.test(t) ? <Waves /> : <Dumbbell />);
  const shown = workouts.filter((w) => x(w.day) >= 0).slice(0, 16);
  const nodes: Node[] = shown.map((w) => ({ id: w.id, x: x(w.day), icon: icon(w.type), title: w.type, sub: [DAY.format(new Date(`${w.day}T00:00:00Z`)), w.minutes ? `${w.minutes} min` : w.note].filter(Boolean).join(", "), on: w.day === LOCAL_DAY.format(new Date()) }));
  const ticks = Array.from({ length: 5 }, (_, i) => { const day = new Date(start + i * 7 * 86_400_000).toISOString().slice(0, 10); return { x: x(day), text: DAY.format(new Date(`${day}T00:00:00Z`)) }; });
  if (!nodes.length) return null;
  return <section className="k-card"><header className="k-h"><h2>Thirty days of training</h2><span>{workouts.length} session{workouts.length === 1 ? "" : "s"}</span></header><Timeline nodes={nodes} ticks={ticks} label="Training sessions over thirty days" /></section>;
}

/** A slot for every day, so a gap in the record is a gap on the chart. */
function daily(series: Day[], pick: (d: Day) => number | null, days = 30): Dot[] {
  const by = new Map(series.map((x) => [x.day, x])), end = Date.parse(`${LOCAL_DAY.format(new Date())}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const at = new Date(end - (days - 1 - i) * 86_400_000), day = at.toISOString().slice(0, 10), row = by.get(day);
    return { at: DAY.format(at), tick: DAY.format(at), v: row ? pick(row) : null };
  });
}

/** How strong the link is, said plainly. A small sample says that it is one. */
function Link({ label, c }: { label: string; c: Corr }) {
  const a = Math.abs(c.r);
  const says = a < 0.2 ? "no real link" : `${a < 0.4 ? "a weak" : a < 0.6 ? "a fair" : "a strong"} link, ${c.r > 0 ? "more goes with more" : "more goes with fewer"}`;
  return <li><b>{label}</b><span>{says}</span><i><u style={{ width: `${Math.round(a * 100)}%` }} /></i><em>{c.n} days{c.n < 10 ? ", too few to trust" : ""}</em></li>;
}
