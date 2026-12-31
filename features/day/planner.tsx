"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, CircleDollarSign, Clock, Dumbbell, HeartPulse, Landmark, NotebookPen, Plus, Receipt, Repeat2, Timer, Users, Utensils, type LucideIcon } from "lucide-react";
import { readLog, sayAct, type Act, type Logged } from "@/core/day/log";
import { turnOver } from "@/core/day/plan";
import { findHabit, type HabitState } from "@/core/habits";
import type { SetLog } from "@/core/health/lift";
import type { State } from "@/core/upkeep";
import { useFocus } from "@/features/focus/use-focus";
import type { GymState } from "@/features/health/use-gym";
import { TZ, tzDay } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ });
const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const sayAt = (d: Date) => clock.format(d).replace(/\b(am|pm)\b/i, (x) => x.toUpperCase());
const ICON: Record<Exclude<Act["kind"], "task">, LucideIcon> = { spend: Receipt, came: CircleDollarSign, holds: Landmark, measure: HeartPulse, set: Dumbbell, ate: Utensils, habit: Repeat2, touch: Users, focus: Timer, note: NotebookPen, journal: BookOpen };

type Undo = () => Promise<unknown> | void;
const send = (url: string, body?: object, method = "POST") => fetch(url, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) }).then((x) => x.json()).catch(() => null) as Promise<{ ok?: boolean; data?: { id?: string } } | null>;

/**
 * The day, typed the way you would say it, whatever it is.
 *
 * Each thing shows as you write it, as what SAGE took it to be: a task with its
 * time, money spent, a set, a habit, a glass of water. A time it had to guess
 * at has a question mark, and pressing it turns morning to evening. All of it
 * can be taken back.
 */
export function Planner({ gym, habits }: { gym: GymState; habits: HabitState[] | null }) {
  const [text, setText] = useState(""), [flip, setFlip] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string; undo?: Undo[] } | null>(null);
  const people = useFeed<State[]>("/api/upkeep?side=people", { everyMs: 10 * 60_000, scopes: ["people"] }).data;
  const acts = useMemo(
    () => readLog(text, TZ, { habits: habits ?? [], people: people ?? [], lifts: gym.known.map((l) => l.name), last: gym.log[gym.log.length - 1]?.lift })
      .map((a): Logged => (a.kind === "task" && a.at && flip[a.title] ? { ...a, at: turnOver(a.at, TZ) } : a)),
    [text, habits, people, gym.known, gym.log, flip],
  );
  useEffect(() => { if (!said?.ok) return; const t = setTimeout(() => setSaid(null), 9000); return () => clearTimeout(t); }, [said]);

  /** Do one. What comes back undoes it; null is that it did not save. */
  const act = async (a: Act): Promise<{ scope: string; undo?: Undo } | null> => {
    const kept = async (scope: string, url: string, body: object, back?: (id?: string) => Undo) => { const r = await send(url, body); return r?.ok ? { scope, undo: back?.(r.data?.id) } : null; };
    switch (a.kind) {
      case "task": return kept("tasks", "/api/task", { title: a.title.slice(0, 200), ...(a.at ? { dueAt: a.at.toISOString() } : {}) }, (id) => () => send(`/api/task/${id}`, undefined, "DELETE"));
      case "spend": return kept("expenses", "/api/expenses", { amount: a.amount, merchant: a.merchant, category: a.category }, (id) => () => send(`/api/expenses?id=${id}`, undefined, "DELETE"));
      case "came": return kept("money", "/api/money", { action: "in", amount: a.amount, from: a.from, kind: a.source }, (id) => () => send(`/api/money?id=${id}`, undefined, "DELETE"));
      case "holds": return kept("money", "/api/money", { action: "balance", amount: a.amount, ...(a.name ? { name: a.name } : {}) });
      case "measure": return kept("health", "/api/health", { [a.what]: a.value }, (id) => () => send(`/api/health?report=${id}`, undefined, "DELETE"));
      case "ate": return kept("health", "/api/fitness", { ate: a.text }, (id) => () => send(`/api/fitness?food=${id}`, undefined, "DELETE"));
      case "habit": {
        if (habits?.find((h) => h.id === a.id)?.today) return { scope: "habits" };
        const mark = (on: boolean) => ({ action: "tick", id: a.id, name: a.name, on, day: tzDay() });
        return kept("habits", "/api/habits", mark(true), () => () => send("/api/habits", mark(false)));
      }
      case "touch": return kept("people", "/api/upkeep?side=people", { action: "mark", id: a.id, on: true }, () => () => send("/api/upkeep?side=people", { action: "mark", id: a.id, on: false }));
      case "note": return kept("notes", "/api/note", { title: a.text.slice(0, 80), content: a.text }, (id) => () => send(`/api/note/${id}`, undefined, "DELETE"));
      case "journal": return kept("notes", "/api/journal", { text: a.text });
      case "focus": {
        const list = (((await send("/api/study", undefined, "GET")) as { data?: { subjects?: { id: string; name: string }[] } } | null)?.data?.subjects ?? []), on = a.on ? findHabit(list, a.on) : null;
        useFocus.getState().start(a.minutes, on?.id, on?.name ?? a.on);
        return { scope: "", undo: () => useFocus.getState().stop(false) };
      }
      case "set": return null; // sets go together, below
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!acts.length || busy) return;
    setBusy(true); setSaid(null);
    const undo: Undo[] = [], lost: Logged[] = [], scopes = new Set<string>();
    const sets = acts.filter((a) => a.kind === "set");
    if (sets.length) {
      if (!gym.ready) lost.push(...sets);
      else {
        const before = gym.log, at = Date.now();
        const more = sets.flatMap((s) => (s.kind === "set" ? Array.from({ length: s.sets }, () => ({ lift: s.lift, kg: s.kg, reps: s.reps })) : [])).map((s, i): SetLog => ({ ...s, at: new Date(at + i).toISOString() }));
        gym.save([...before, ...more]);
        undo.push(() => gym.save(before));
      }
    }
    const rest = acts.filter((a) => a.kind !== "set"), done = await Promise.all(rest.map(act));
    for (const [i, a] of rest.entries()) {
      const r = done[i];
      if (!r) lost.push(a); else { if (r.undo) undo.push(r.undo); if (r.scope) scopes.add(r.scope); }
    }
    setBusy(false);
    for (const s of scopes) notifyDataChanged(s);
    const name = (a: Act) => (a.kind === "task" ? a.title : sayAct(a).join(" "));
    if (lost.length < acts.length) sound.success();
    // Only what was lost is left in the box, so pressing Add again can't double the rest.
    setText(lost.map((a) => a.from).join(", ")); if (!lost.length) setFlip({});
    const back = undo.length ? [...undo.reverse(), () => { for (const s of scopes) notifyDataChanged(s); }] : undefined;
    setSaid(lost.length ? { ok: false, text: `Not saved: ${lost.map(name).join(", ")}. Try again.`, undo: back } : { ok: true, text: acts.length === 1 ? `${name(acts[0])}, in.` : `${acts.length} things are in.`, undo: back });
  };
  const takeBack = async () => { const all = said?.undo ?? []; setSaid(null); for (const u of all) await u(); sound.tick(); };
  const heard = said && <p className={said.ok ? "" : "k-err"} role={said.ok ? "status" : "alert"}>{said.text}{said.undo && <button type="button" onClick={() => void takeBack()}>Undo</button>}</p>;

  return (
    <form className="hd-plan" onSubmit={add}>
      <div className="hd-ask">
        <input value={text} onChange={(e) => { setText(e.target.value); setSaid(null); }} placeholder="gym at 8, ate 2 roti and dal, bench 80 x 5" aria-label="Say what the day holds, or what you did" autoComplete="off" maxLength={600} />
        <button type="submit" disabled={!acts.length || busy}>{busy ? <i className="spin-b" aria-hidden /> : <Plus aria-hidden />} Add</button>
      </div>
      <div className="hd-chips" aria-live="polite">
        {acts.map((a, i) => {
          if (a.kind !== "task") { const Icon = ICON[a.kind], [b, rest] = sayAct(a); return <span key={i}><Icon aria-hidden /><b>{b}</b>{rest}</span>; }
          const when = a.at ? `${tzDay(a.at) === tzDay(new Date()) ? "today" : date.format(a.at)}${a.timed ? `, ${sayAt(a.at)}` : ""}` : "any time";
          return a.timed && a.at
            ? <button type="button" key={i} onClick={() => setFlip((f) => ({ ...f, [a.title]: !f[a.title] }))} title="Turn morning to evening"><Clock aria-hidden /><b>{a.title}</b>{when}{a.guessed && !(a.title in flip) ? "?" : ""}</button>
            : <span key={i}><b>{a.title}</b>{when}</span>;
        })}
        {!acts.length && heard}
      </div>
      {acts.length > 0 && said && !said.ok && heard}
    </form>
  );
}
