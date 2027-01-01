"use client";

import { useEffect, useState } from "react";
import { asItems, restAfter, sumOf, type Item, type Live } from "@/core/fitness/routines";
import { oneRep, type Past } from "@/core/health/lift";
import { useRest } from "@/features/health/rest";
import type { GymState } from "@/features/health/use-gym";
import { Big } from "@/components/kit";
import { sound } from "@/lib/sound";
import { Items } from "./items";
import type { LiveState } from "./use-routines";

const span = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600); return `${h ? `${h}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`; };
export interface Done { name: string; minutes: number; sets: number; volume: number; bests: string[]; items: Item[]; from?: string }

/** A workout under way: tick a set and it is saved, the rest clock starts, and a best says so. */
export function Workout({ live: l, state, gym, past, yours, done, check }: { live: Live; state: LiveState; gym: GymState; past: (lift: string) => Past | null; yours: string[]; done: (d: Done) => void; check: (lift: string) => void }) {
  const rest = useRest(), [now, setNow] = useState(() => Date.now()), [ending, setEnding] = useState<"" | "finish" | "drop">(""), [note, setNote] = useState(l.note ?? ""), [best, setBest] = useState("");
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = sumOf(l, now), all = s.sets + s.left;
  const tick = (i: number, n: number) => {
    const it = l.items[i], x = it.sets[n]; setBest("");
    if (x.at) { sound.tick(); state.change({ ...l, items: l.items.map((y, j) => (j === i ? { ...y, sets: y.sets.map(({ at, ...z }, k) => (k === n || !at ? z : { ...z, at })) } : y)) }); return; }
    // A blank box is what it showed: last time's figure, or your own weight for one rep of nothing.
    const was = past(it.lift), kg = x.kg ?? was?.sets.at(-1)?.kg ?? 0, reps = x.reps ?? was?.sets.at(-1)?.reps ?? null;
    if (!reps) { setBest(`How many ${it.secs ? "seconds" : "reps"}? Type it in first.`); return; }
    const used = new Set(l.items.flatMap((y) => y.sets.map((z) => z.at))); let at = Date.now(); while (used.has(new Date(at).toISOString())) at++;
    const set = { lift: it.lift, kg, reps, kind: x.kind }, hit = !it.secs && gym.best(set);
    if (hit) { sound.success(); setBest(`New best, ${it.lift}: ${kg} kg for ${reps}${oneRep(set) ? `, about ${oneRep(set)} kg for one` : ""}`); } else sound.tick();
    state.change({ ...l, items: l.items.map((y, j) => (j === i ? { ...y, sets: y.sets.map((z, k) => (k === n ? { ...z, kg, reps, at: new Date(at).toISOString() } : z)) } : y)) });
    const wait = restAfter(l.items, i); if (wait && x.kind !== "w") rest.start(wait); else if (!wait) rest.stop();
  };
  const finish = () => {
    const bests = l.items.flatMap((it) => { if (it.secs) return []; const mineOf = gym.known.find((k) => k.name === it.lift)?.best, top = it.sets.filter((x) => x.at && x.kind !== "w").sort((a, b) => (b.kg ?? 0) - (a.kg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0]; return top?.kg && mineOf && (top.kg > mineOf.kg || (top.kg === mineOf.kg && (top.reps ?? 0) > (mineOf.reps ?? 1e9))) ? [`${it.lift}, ${top.kg} kg for ${top.reps}`] : []; });
    const kept = { ...l, items: l.items.map((it) => ({ ...it, sets: it.sets.filter((x) => x.at) })).filter((it) => it.sets.length) };
    if (!state.finish(l, note.trim())) { setBest("SAGE can't be reached right now. The workout is kept here, so finish it once you have signal."); return; }
    sound.success(); done({ name: l.name, minutes: s.minutes, sets: s.sets, volume: s.volume, bests, items: asItems(l.from ? l : kept), from: l.from });
  };
  return (
    <section className="gx-live" aria-label="Workout under way">
      <header className="gx-live-h">
        <div><input className="gx-name" value={l.name} maxLength={60} aria-label="Name of this workout" onChange={(e) => state.change({ ...l, name: e.target.value })} onBlur={() => { const name = l.name.trim() || "Workout"; state.change({ ...l, name }, s.sets ? { name } : undefined); }} />
          <p>{l.day !== gym.today ? "Started yesterday. " : ""}Every set you tick is saved.</p></div>
        <dl><div><dt>Time</dt><dd><Big v={span(now - Date.parse(l.start))} /></dd></div><div><dt>Sets</dt><dd><Big v={s.sets} /></dd></div><div><dt>Moved</dt><dd><Big v={s.volume.toLocaleString("en-IN")} unit="kg" /></dd></div></dl>
      </header>
      <i className="gx-bar" aria-hidden><b style={{ width: `${all ? (s.sets / all) * 100 : 0}%` }} /></i>
      <div className="gx-stick">{rest.bar}<p role="status">{best}</p></div>
      {gym.state === "failed" && <p className="k-err">Not saved. The sets are only on this page. <button type="button" className="ft-link" onClick={gym.retry}>Try again</button></p>}
      <Items items={l.items} set={(items) => state.change({ ...l, items })} past={past} yours={yours} tick={tick} check={check} />
      {ending === "finish" ? <div className="gx-end"><label>A note for next time<textarea className="fld" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /></label><p className="k-note">{s.left ? `${s.left} set${s.left === 1 ? "" : "s"} not ticked. They are left out.` : "Every set is ticked."}</p><div><button type="button" className="act go" onClick={finish}>Finish</button><button type="button" className="act" onClick={() => setEnding("")}>Keep going</button></div></div>
        : ending === "drop" ? <div className="gx-end"><p>Throw this workout away{s.sets ? `, with its ${s.sets} ticked set${s.sets === 1 ? "" : "s"}` : ""}?</p><div><button type="button" className="act" onClick={() => { sound.tick(); state.drop(); }}>Throw it away</button><button type="button" className="act go" onClick={() => setEnding("")}>Keep it</button></div></div>
          : <div className="gx-end"><div><button type="button" className="act go" disabled={!s.sets} onClick={() => setEnding("finish")}>Finish the workout</button><button type="button" className="act" onClick={() => setEnding("drop")}>Discard</button></div>{!s.sets && <p className="k-note">Tick a set to finish.</p>}</div>}
    </section>
  );
}
