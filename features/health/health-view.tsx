"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Send, Smartphone, Target, Trash2 } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Rings, type Lit } from "@/components/rings";
import { Standby } from "@/components/standby";
import { TZ } from "@/lib/config";
import "./health.css";
import { FromPhone } from "./components/from-phone";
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
const CELLS = 40;

export function HealthView() {
  const [d, setD] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const [wo, setWo] = useState({ type: "Run", minutes: "", intensity: "moderate", kcal: "" });
  const [manual, setManual] = useState({ steps: "", sleepHours: "", activeKcal: "", restingHr: "", weightKg: "" });
  const [editGoals, setEditGoals] = useState(false);
  const [goalDraft, setGoalDraft] = useState<Goals | null>(null);
  const [coachQ, setCoachQ] = useState("");
  const [coachA, setCoachA] = useState<string | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);

  const load = useCallback(async () => {
    const j = await fetch("/api/health?days=30").then((r) => r.json()).catch(() => null);
    if (j?.ok) { setD(j.data); setLoadError(null); }
    else setLoadError(j?.error ?? "Couldn't reach your health data.");
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true); setNote(null);
    const j = await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!j?.ok) setNote("That did not save. Try it again.");
    void load();
    return Boolean(j?.ok);
  };

  const addWorkout = async () => {
    if (!wo.minutes) return;
    const ok = await post({ entry: "workout", type: wo.type, minutes: Number(wo.minutes), intensity: wo.intensity, kcal: wo.kcal ? Number(wo.kcal) : null });
    if (ok) setWo({ type: "Run", minutes: "", intensity: "moderate", kcal: "" });
  };
  const delWorkout = async (id: string) => {
    setD((p) => (p ? { ...p, workouts: p.workouts.filter((w) => w.id !== id) } : p));
    await fetch(`/api/health?id=${id}`, { method: "DELETE" }).catch(() => {});
    load();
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

  const g = d?.goals, t = d?.today;
  const today = !d ? [] : [
    { name: "Steps", v: t?.steps ?? null, goal: d.goals.steps, says: n0(t?.steps), of: n0(d.goals.steps) },
    { name: "Sleep", v: t?.sleepHours ?? null, goal: d.goals.sleepHours, says: t?.sleepHours == null ? "–" : `${n1(t.sleepHours)}h`, of: `${d.goals.sleepHours}h` },
    { name: "Burned", v: t?.activeKcal ?? null, goal: d.goals.activeKcal, says: n0(t?.activeKcal), of: `${n0(d.goals.activeKcal)} kcal` },
    { name: "Water", v: t?.waterMl ?? null, goal: d.goals.waterMl, says: n0(t?.waterMl), of: `${n0(d.goals.waterMl)} ml` },
  ];
  const met = today.filter((x) => x.v !== null && x.v >= x.goal).length;

  return (
    <div className="pg hlt">
      <PageHead
        title={!d ? (loadError ? "Your health data could not be read" : "Reading your body") : t?.steps == null && t?.sleepHours == null ? "Nothing in for today yet" : [t?.steps != null && `${n0(t.steps)} steps`, t?.sleepHours != null && `${n1(t.sleepHours)}h slept`].filter(Boolean).join(", ")}
        facts={[!!d?.streak && `${d.streak} days running`, d && `${d.workoutsThisWeek} of ${d.goals.workoutsPerWeek} workouts this week`, !!d && d.sleepDebt > 0.5 && `${n1(d.sleepDebt)}h of sleep owed`, note]}
      >
        <button onClick={() => setPhone((x) => !x)} className={`act${phone ? " on" : ""}`} aria-expanded={phone}><Smartphone aria-hidden /> Send from iPhone</button>
        <button onClick={() => { setGoalDraft(d?.goals ?? null); setEditGoals((x) => !x); }} disabled={!d} className={`act${editGoals ? " on" : ""}`} aria-expanded={editGoals}><Target aria-hidden /> Goals</button>
      </PageHead>

      {phone && <FromPhone />}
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

      {!d && <Standby sight="gyro" title={loadError ? "The database did not answer" : "One moment"} actions={loadError && <button className="act go" onClick={() => void load()}><RefreshCw aria-hidden /> Try again</button>}>{loadError ?? "Thirty days of steps, sleep and training."}</Standby>}

      {d && g && (
        <>
          <div className="hlt-top">
            <Box title="Today" n={`${met} of 4 goals met`}>
              <Rings
                hot={hot} label={today.map((x) => `${x.name} ${x.says} of ${x.of}`).join(", ")}
                rings={today.map((x) => { const lit = x.v === null ? 0 : Math.round(Math.min(1, x.v / x.goal) * CELLS); return Array.from({ length: CELLS }, (_, i): Lit => (i < lit ? "on" : "none")); })}
              >
                <b>{t?.steps != null ? `${Math.min(999, Math.round((t.steps / g.steps) * 100))}%` : "–"}</b><span>steps</span>
              </Rings>
              <ol className="hlt-key">
                {today.map((x, i) => <li key={x.name} onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}><span>{x.name}</span><b>{x.says}</b><em>of {x.of}</em></li>)}
                <li><span>Resting heart</span><b>{n0(t?.restingHr)}</b><em>bpm</em></li>
              </ol>
              <div className="hlt-water">
                <button className="act" onClick={() => void post({ waterMl: 250 })} disabled={busy}><Plus aria-hidden /> 250 ml water</button>
                <button className="act" onClick={() => void post({ waterMl: 500 })} disabled={busy}><Plus aria-hidden /> 500 ml</button>
              </div>
            </Box>
            <div className="pg-stack">
              <ReadinessPanel />
              <Box title="Steps, thirty days" n={d.averages.steps == null ? "none in yet" : `${n0(d.averages.steps)} on average`}><Bars series={d.series} pick={(x) => x.steps} goal={g.steps} /></Box>
              <Box title="Sleep, thirty days" n={d.averages.sleepHours == null ? "none in yet" : `${n1(d.averages.sleepHours)}h on average`}><Bars series={d.series} pick={(x) => x.sleepHours} goal={g.sleepHours} /></Box>
              <Box title="Log today by hand" n="fill in any of them">
                <form className="hlt-form" onSubmit={(e) => { e.preventDefault(); void logManual(); }}>
                  {([["steps", "Steps"], ["sleepHours", "Hours slept"], ["activeKcal", "Active kcal"], ["restingHr", "Resting heart"], ["weightKg", "Weight, kg"]] as const).map(([k, label]) => (
                    <label key={k}><span>{label}</span><input className="fld" type="number" min={0} step="any" value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} /></label>
                  ))}
                  <button className="act go" disabled={busy || !Object.values(manual).some(Boolean)}><Plus aria-hidden /> Record</button>
                </form>
              </Box>
            </div>
            <div className="pg-stack">
              <Box title="Log a workout" n={`${d.workoutsThisWeek} of ${g.workoutsPerWeek} this week`}>
                <form className="hlt-form two" onSubmit={(e) => { e.preventDefault(); void addWorkout(); }}>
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
            </div>
          </div>

          <div className="pg-half"><TrainingPanel /><ProgressPanel /></div>

          <div className="pg-half">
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
        </>
      )}
    </div>
  );
}

/**
 * A slot for every one of the last thirty days whether or not it reported, so
 * a gap reads as a gap instead of two readings stretched across the month.
 */
function Bars({ series, pick, goal, days = 30 }: { series: Day[]; pick: (d: Day) => number | null; goal: number; days?: number }) {
  const byDay = new Map(series.map((x) => [x.day, x]));
  const cursor = new Date();
  cursor.setDate(cursor.getDate() - (days - 1));
  const axis = Array.from({ length: days }, () => {
    const day = LOCAL_DAY.format(cursor);
    const row = byDay.get(day);
    cursor.setDate(cursor.getDate() + 1);
    return { day, v: row ? pick(row) : null };
  });
  const max = Math.max(goal, ...axis.map((a) => a.v ?? 0), 1);
  return (
    <div className="hlt-bars" style={{ ["--goal" as string]: `${(goal / max) * 100}%` }}>
      {axis.map(({ day, v }) => <i key={day} title={`${DAY.format(new Date(`${day}T00:00:00Z`))}: ${v == null ? "nothing in" : v.toLocaleString("en-IN")}`} className={v == null ? "" : v >= goal ? "hit" : "some"} style={{ height: `${v == null ? 3 : Math.max(4, (v / max) * 100)}%` }} />)}
    </div>
  );
}

/** How strong the link is, said plainly. A small sample says that it is one. */
function Link({ label, c }: { label: string; c: Corr }) {
  const a = Math.abs(c.r);
  const says = a < 0.2 ? "no real link" : `${a < 0.4 ? "a weak" : a < 0.6 ? "a fair" : "a strong"} link, ${c.r > 0 ? "more goes with more" : "more goes with fewer"}`;
  return <li><b>{label}</b><span>{says}</span><i><u style={{ width: `${Math.round(a * 100)}%` }} /></i><em>{c.n} days{c.n < 10 ? ", too few to trust" : ""}</em></li>;
}
