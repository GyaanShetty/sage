"use client";

import { useCallback, useMemo, useState } from "react";
import { Copy, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { lifts, pastOf, repeatOf, type Session } from "@/core/health/lift";
import { asItems, begin, DAY_NAMES, itemsOf, logOf, minutesOf, routineFrom, sayRoutine, weekday, type Item, type Routine } from "@/core/fitness/routines";
import { nextDay, planOf } from "@/core/fitness/plan";
import type { GymState } from "@/features/health/use-gym";
import { Big, Trend } from "@/components/kit";
import { sound } from "@/lib/sound";
import { Items } from "./items";
import { Workout, type Done } from "./live";
import { Train } from "./train";
import type { FitState } from "./use-fit";
import type { LiveState, RoutineState } from "./use-routines";
import "./gym.css";

const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const on = (day: string, f = DATE) => f.format(new Date(`${day}T00:00:00Z`)), n = (v: number) => Math.round(v).toLocaleString("en-IN");
export type Part = "mine" | "plan" | "past" | "lifts";
const PARTS: [Part, string][] = [["mine", "My routines"], ["plan", "SAGE's plan"], ["past", "History"], ["lifts", "Lifts"]];

/** One of your routines, being written. Nothing changes until it's saved. */
function Edit({ r, save, close, past, yours, wrong }: { r: Routine; save: (r: Routine) => Promise<boolean>; close: () => void; past: Parameters<typeof Items>[0]["past"]; yours: string[]; wrong: string }) {
  const [name, setName] = useState(r.name), [items, setItems] = useState<Item[]>(r.items), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); const ok = await save({ ...r, name: name.trim() || "Routine", items }); setBusy(false); if (ok) { sound.success(); close(); } };
  return (
    <section className="gx-live">
      <header className="gx-live-h"><div><input className="gx-name" value={name} autoFocus={!r.items.length} maxLength={60} placeholder="Name it, like Push day" aria-label="Name of the routine" onChange={(e) => setName(e.target.value)} /><p>Leave a weight empty and it uses the one from last time.</p></div></header>
      <Items items={items} set={setItems} past={past} yours={yours} />
      <div className="gx-end"><div><button type="button" className="act go" disabled={busy || !items.length} onClick={() => void go()}>Save the routine</button><button type="button" className="act" onClick={close}>Cancel</button></div>{!items.length && <p className="k-note">Add a lift to save it.</p>}{wrong && <p className="k-err" role="alert">{wrong}</p>}</div>
    </section>
  );
}

/** A day already trained: what was done, and a way to put it right. */
function Day({ s, gym, again, keep, past, yours }: { s: Session; gym: GymState; again: (s: Session) => void; keep: (s: Session) => void; past: Parameters<typeof Items>[0]["past"]; yours: string[] }) {
  const [edit, setEdit] = useState<Item[] | null>(null), [note, setNote] = useState(s.note ?? ""), [ask, setAsk] = useState(false), [wrong, setWrong] = useState(""), [busy, setBusy] = useState(false);
  const volume = (s.log ?? []).reduce((a, x) => a + (x.secs || x.kind === "w" ? 0 : x.kg * x.reps), 0), sets = s.exercises.reduce((a, e) => a + e.sets, 0), items = s.log ? itemsOf(s.log) : [];
  const put = async (next: Item[] | null) => {
    // A set added now has no time of its own, so it goes in after the last one there was.
    const base = Date.parse(s.log?.at(-1)?.at ?? `${s.day}T12:00:00Z`); let k = 0;
    const log = next ? logOf(next.map((i) => ({ ...i, sets: i.sets.filter((x) => x.reps).map((x) => ({ ...x, at: x.at ?? new Date(base + ++k).toISOString() })) })), s.day) : [];
    setBusy(true); const bad = await gym.saveDay(s.day, log, next ? { note: note.trim() } : {}); setBusy(false); setWrong(bad); if (!bad) { sound.tick(); setEdit(null); setAsk(false); }
  };
  return (
    <details className="gx-day">
      <summary><span><b>{s.title}</b><small>{s.day === gym.today ? "Today" : on(s.day)}{s.source === "hevy" ? ", from Hevy" : ""}</small></span><em>{sets ? `${sets} sets` : ""}{s.minutes ? `${sets ? ", " : ""}${s.minutes} min` : ""}{volume ? `, ${n(volume)} kg` : ""}</em></summary>
      {edit ? <div className="gx-fix"><Items items={edit} set={setEdit} past={past} yours={yours} /><label>Note<textarea className="fld" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /></label><div className="gx-acts"><button type="button" className="act go" disabled={busy} onClick={() => void put(edit)}>Save</button><button type="button" className="act" onClick={() => setEdit(null)}>Cancel</button></div></div>
        : <><ul className="gx-did">{items.length ? items.map((i) => <li key={i.lift}><span>{i.lift}</span><small>{i.sets.map((x) => `${x.kind ? `${x.kind.toUpperCase()} ` : ""}${x.kg ? `${x.kg} × ` : ""}${x.reps}${i.secs ? " s" : ""}`).join(",  ")}</small></li>) : s.exercises.map((e) => <li key={e.name}><span>{e.name}</span><small>{e.sets} sets{e.topSetKg ? `, top ${e.topSetKg} kg` : ""}</small></li>)}</ul>{s.note && <p className="gx-said">{s.note}</p>}
          <div className="gx-acts">{s.exercises.length > 0 && <><button type="button" className="act" onClick={() => again(s)}><Play aria-hidden /> Do it again</button><button type="button" className="act" onClick={() => keep(s)}><Copy aria-hidden /> Save as a routine</button></>}{s.log && <><button type="button" className="act" onClick={() => setEdit(items)}><Pencil aria-hidden /> Edit</button>{ask ? <button type="button" className="act" disabled={busy} onClick={() => void put(null)}>Delete it, sure</button> : <button type="button" className="act" onClick={() => setAsk(true)}><Trash2 aria-hidden /> Delete</button>}</>}</div></>}
      {wrong && <p className="k-err" role="alert">{wrong}</p>}
    </details>
  );
}

function Lifted({ gym }: { gym: GymState }) {
  const all = useMemo(() => lifts(gym.sessions), [gym.sessions]), [name, setName] = useState(""), at = all.find((l) => l.name === name) ?? all[0], was = useMemo(() => (at ? pastOf(gym.sessions, at.name) : []), [at, gym.sessions]);
  const [show, setShow] = useState<"one" | "top" | "volume">("one");
  if (!at) return <section><p className="k-note">Your lifts and how they move show up here after the first set.</p></section>;
  const has = was.some((w) => w.one), key = show === "one" && !has ? "top" : show, dots = [...was].reverse().map((w) => ({ at: on(w.day), tick: on(w.day, SHORT), v: w[key] || null }));
  const best = (k: "one" | "top" | "volume") => was.reduce<(typeof was)[number] | null>((a, w) => (w[k] > (a?.[k] ?? 0) ? w : a), null), most = was.flatMap((w) => w.sets.filter((s) => s.kind !== "w").map((s) => ({ ...s, day: w.day }))).sort((a, b) => b.reps - a.reps)[0];
  const facts: [string, number | null, string, string | undefined][] = [["Best for one, worked out", best("one")?.one ?? null, "kg", best("one")?.day], ["Heaviest", best("top")?.top ?? null, "kg", best("top")?.day], ["Most in a day", best("volume") ? Math.round(best("volume")!.volume) : null, "kg", best("volume")?.day], [most?.secs ? "Longest hold" : "Most reps", most?.reps ?? null, most?.secs ? "s" : most?.kg ? `at ${most.kg} kg` : "", most?.day]];
  return (
    <div className="gx-lifts">
      <nav aria-label="Your lifts">{all.map((l) => <button key={l.name} type="button" aria-pressed={l.name === at.name} onClick={() => setName(l.name)}><span>{l.name}</span><small>{l.sessions.length}×</small></button>)}</nav>
      <section>
        <header className="k-h"><h2>{at.name}</h2><div className="pick" role="group" aria-label="Show">{([["one", "Best for one"], ["top", "Heaviest"], ["volume", "Moved"]] as const).map(([k, say]) => <button key={k} type="button" aria-pressed={key === k} disabled={k === "one" && !has} onClick={() => setShow(k)}>{say}</button>)}</div></header>
        <Trend dots={dots} label={`${at.name} over time`} say={(v) => `${n(v)} kg`} height={210} />
        <dl className="gx-facts">{facts.map(([k, v, u, d]) => <div key={k}><dt>{k}</dt><dd><Big v={v === null || !v ? null : v} unit={v ? u : undefined} /><small>{d ? on(d) : ""}</small></dd></div>)}</dl>
        <ul className="gx-did">{was.slice(0, 8).map((w) => <li key={w.day}><span>{w.day === gym.today ? "Today" : on(w.day)}</span><small>{w.sets.length ? w.sets.map((s) => `${s.kind ? `${s.kind.toUpperCase()} ` : ""}${s.kg ? `${s.kg} × ` : ""}${s.reps}`).join(",  ") : `${w.count} sets, top ${w.top} kg`}</small></li>)}</ul>
      </section>
    </div>
  );
}

export function Gym({ gym, fit, mine, state, part, setPart, check }: { gym: GymState; fit: FitState; mine: RoutineState; state: LiveState; part: Part; setPart: (p: Part) => void; check: (lift: string) => void }) {
  const [edit, setEdit] = useState<Routine | null>(null), [done, setDone] = useState<Done | null>(null), [gone, setGone] = useState<{ r: Routine; list: Routine[]; week: (string | null)[] } | null>(null), [ask, setAsk] = useState("");
  const past = useCallback((lift: string) => pastOf(gym.sessions, lift).find((p) => p.day < (state.live?.day ?? gym.today)) ?? null, [gym.sessions, gym.today, state.live?.day]);
  const yours = useMemo(() => [...new Set([...lifts(gym.sessions).map((l) => l.name), ...mine.list.flatMap((r) => r.items.map((i) => i.lift))])], [gym.sessions, mine.list]);
  const start = (r: { id?: string; name: string; items: Item[] }) => { sound.blip(); setDone(null); state.start(begin(r, gym.today, past)); scrollTo({ top: 0 }); };
  const put = (r: Routine) => mine.save({ week: mine.week, list: mine.list.some((x) => x.id === r.id) ? mine.list.map((x) => (x.id === r.id ? r : x)) : [...mine.list, r] });
  const itemsFrom = (s: Session) => { const got = repeatOf([s], "9999-12-31"); return got ? asItems({ items: itemsOf(got.log) }) : []; };
  if (state.live) return <Workout check={check} live={state.live} state={state} gym={gym} past={past} yours={yours} done={setDone} />;
  if (edit) return <Edit key={edit.id} r={edit} save={put} close={() => setEdit(null)} past={past} yours={yours} wrong={mine.wrong} />;
  const day = gym.today ? weekday(gym.today) : 0, days = planOf(fit.profile.setup), due = gym.today ? days[nextDay(days, gym.sessions, gym.today)] : days[0], todays = mine.list.find((r) => r.id === mine.week[day]);
  const drop = (r: Routine) => { setGone({ r, list: mine.list, week: mine.week }); void mine.save({ list: mine.list.filter((x) => x.id !== r.id), week: mine.week.map((x) => (x === r.id ? null : x)) }); };
  return (
    <div className="gx">
      {done && <section className="gx-done" role="status"><header className="k-h"><h2>{done.name}, done</h2></header><dl className="gx-facts"><div><dt>Time</dt><dd><Big v={done.minutes} unit="min" /></dd></div><div><dt>Sets</dt><dd><Big v={done.sets} /></dd></div><div><dt>Moved</dt><dd><Big v={n(done.volume)} unit="kg" /></dd></div><div><dt>Bests</dt><dd><Big v={done.bests.length} /></dd></div></dl>{done.bests.length > 0 && <ul>{done.bests.map((b) => <li key={b}>{b}</li>)}</ul>}
        <div className="gx-acts">{!done.from && <button type="button" className="act" onClick={() => setEdit({ id: crypto.randomUUID(), name: done.name, items: done.items })}>Save as a routine</button>}{done.from && <button type="button" className="act" onClick={() => { const r = mine.list.find((x) => x.id === done.from); if (r) void put({ ...r, items: done.items }).then((ok) => ok && setDone(null)); }}>Update the routine to match</button>}<button type="button" className="act" onClick={() => setDone(null)}>Close</button></div></section>}
      <div className="ft-ask"><div className="pick" role="group" aria-label="Part of the gym">{PARTS.map(([k, say]) => <button key={k} type="button" aria-pressed={part === k} onClick={() => { sound.tick(); setPart(k); }}>{say}</button>)}</div>
        <button type="button" className="act go" disabled={!gym.ready} onClick={() => start(todays ?? { name: "Workout", items: [] })}><Play aria-hidden /> {todays ? `Start ${todays.name}` : "Start an empty workout"}</button></div>
      {mine.wrong && <p className="k-err gx-wrong" role="alert">{mine.wrong}</p>}
      {part === "mine" && <>
        <section>
          <header className="k-h"><h2>My routines</h2><button type="button" className="act" disabled={!mine.ready || mine.list.length >= 40} onClick={() => setEdit({ id: crypto.randomUUID(), name: "", items: [] })}><Plus aria-hidden /> New routine</button></header>
          {gone && <p className="gx-gone" role="status">{gone.r.name} deleted. <button type="button" className="ft-link" onClick={() => { void mine.save({ list: gone.list, week: gone.week }); setGone(null); }}>Undo</button></p>}
          {!mine.list.length ? <div className="gx-none"><p>{mine.failed ? "Your routines did not load. They are asked for again by themselves." : mine.ready ? "None yet. Write one with your own lifts, sets, weights and rests, or start from what SAGE would have you do next." : "Reading your routines"}</p>{mine.ready && <button type="button" className="act" onClick={() => setEdit(routineFrom(due))}><Copy aria-hidden /> Start from {due.name}</button>}</div>
            : <ul className="gx-list">{mine.list.map((r) => <li key={r.id}><div><h3>{r.name}</h3><p>{sayRoutine(r)}</p><small>{r.items.reduce((a, i) => a + i.sets.length, 0)} sets, about {minutesOf(r)} min</small></div><div className="gx-acts"><button type="button" className="act go" disabled={!gym.ready} onClick={() => start(r)}><Play aria-hidden /> Start</button><button type="button" className="act icon" aria-label={`Edit ${r.name}`} onClick={() => setEdit(r)}><Pencil aria-hidden /></button><button type="button" className="act icon" aria-label={`Copy ${r.name}`} onClick={() => setEdit({ ...r, id: crypto.randomUUID(), name: `${r.name} copy`.slice(0, 60) })}><Copy aria-hidden /></button>{ask === r.id ? <button type="button" className="act" onClick={() => { setAsk(""); drop(r); }}>Delete</button> : <button type="button" className="act icon" aria-label={`Delete ${r.name}`} onClick={() => setAsk(r.id)}><Trash2 aria-hidden /></button>}</div></li>)}</ul>}
        </section>
        {mine.list.length > 0 && <section><header className="k-h"><h2>My week</h2><span>what each day is for</span></header><div className="gx-week">{DAY_NAMES.map((d, i) => <label key={d} className={i === day ? "now" : ""}><span>{d}{i === day ? ", today" : ""}</span><select className="fld" value={mine.week[i] ?? ""} onChange={(e) => void mine.save({ list: mine.list, week: mine.week.map((x, j) => (j === i ? e.target.value || null : x)) })}><option value="">Off</option>{mine.list.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>)}</div></section>}
      </>}
      {part === "plan" && <><section className="gx-keep"><p>SAGE works this out from three answers. To change its lifts or sets, make it yours.</p><button type="button" className="act" onClick={() => setEdit(routineFrom(due))}><Copy aria-hidden /> Copy {due.name} to my routines</button><button type="button" className="act" disabled={!mine.ready || mine.list.length + days.length > 40} onClick={() => { void mine.save({ week: mine.week, list: [...mine.list, ...days.map(routineFrom)] }).then((ok) => ok && setPart("mine")); }}><Copy aria-hidden /> Copy all {days.length} days</button></section><Train gym={gym} fit={fit} /></>}
      {part === "past" && <section><header className="k-h"><h2>History</h2><span>{gym.sessions.length} in 200 days</span></header>{gym.sessions.length ? gym.sessions.map((s) => <Day key={s.id} s={s} gym={gym} past={past} yours={yours} again={(x) => start({ name: x.title, items: itemsFrom(x) })} keep={(x) => setEdit({ id: crypto.randomUUID(), name: x.title, items: itemsFrom(x) })} />) : <p className="k-note">Nothing trained yet.</p>}</section>}
      {part === "lifts" && <Lifted gym={gym} />}
    </div>
  );
}
