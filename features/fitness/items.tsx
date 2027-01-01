"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Link2, MoreHorizontal, Plus, Repeat2, StickyNote, Timer, Video, Trash2, X } from "lucide-react";
import { MUSCLE_NAMES, musclesOf, platesFor, type Past, type SetKind } from "@/core/health/lift";
import { itemOf, lastSet, undone, type Item, type PlanSet } from "@/core/fitness/routines";
import { formFor } from "@/core/fitness/form";
import { liftNamed } from "@/core/fitness/catalogue";
import { Picker } from "./picker";

export const KINDS: [SetKind | "", string, string][] = [["", "Working set", ""], ["w", "Warm-up", "W"], ["d", "Drop set", "D"], ["f", "To failure", "F"]];
const RESTS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300], clock = (s: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "no rest");
const BAR = /bench press|barbell|deadlift|\bsquat|overhead press|push press|rdl|rack pull|good morning|pendlay|hip thrust/i, NOBAR = /dumbbell|machine|smith|cable|goblet|split|jump|trap|hack|pendulum|belt|pistol|sissy|single/i;
const plates = (lift: string, kg: number | null) => { const p = kg && BAR.test(lift) && !NOBAR.test(lift) ? platesFor(kg) : null; return p?.each.length ? `${p.each.join(" + ")} a side` : ""; };

/** A number you can type, that lets go of its text once you leave it. */
export function Num({ v, set, label, max, whole, hint }: { v: number | null; set: (n: number | null) => void; label: string; max: number; whole?: boolean; hint?: string }) {
  const [text, setText] = useState<string | null>(null);
  return <input className="gx-num" inputMode={whole ? "numeric" : "decimal"} aria-label={label} placeholder={hint ?? "–"} value={text ?? (v === null ? "" : String(v))} onFocus={(e) => { setText(v === null ? "" : String(v)); e.currentTarget.select(); }} onBlur={() => setText(null)}
    onChange={(e) => { const t = e.target.value.replace(",", "."); if (!/^\d{0,4}(\.\d{0,2})?$/.test(t) || (whole && t.includes("."))) return; setText(t); const n = t === "" || t === "." ? null : Number(t); if (n === null || n <= max) set(n); }} />;
}

/**
 * Lifts and their sets, as a table you type into.
 *
 * The same one for a routine, for a workout under way and for putting an old
 * day right. `tick` is what makes it a workout: with it each set has a button
 * for when it's done.
 */
export function Items({ items, set, past, yours, tick, check }: { items: Item[]; set: (next: Item[]) => void; past: (lift: string) => Past | null; yours: string[]; tick?: (item: number, at: number) => void; /** Opens the form check on a lift. */ check?: (lift: string) => void }) {
  const [adding, setAdding] = useState<"" | "new" | number>(""), [menu, setMenu] = useState(""), [noting, setNoting] = useState("");
  const change = (i: number, by: Partial<Item>) => set(items.map((x, j) => (j === i ? { ...x, ...by } : x)));
  const row = (i: number, n: number, by: Partial<PlanSet>) => change(i, { sets: items[i].sets.map((s, j) => (j === n ? { ...s, ...by } : s)) });
  const move = (i: number, by: number) => { const next = [...items], [x] = next.splice(i, 1); next.splice(i + by, 0, x); set(next); setMenu(""); };
  return (
    <div className="gx-items">
      {items.map((it, i) => {
        const was = past(it.lift), known = musclesOf(it.lift).main[0], m = it.on ?? liftNamed(it.lift)?.muscle ?? known, top = Math.max(0, ...it.sets.filter((s) => s.kind !== "w").map((s) => s.kg ?? 0)), say = plates(it.lift, top), open = menu === it.key, did = it.sets.some((s) => s.at);
        return (
          <section key={it.key} className={`gx-item${it.pair ? " pair" : ""}${i && items[i - 1].pair ? " paired" : ""}`} aria-label={it.lift}>
            <header><div><h3>{it.lift}</h3><small>{m ? MUSCLE_NAMES[m][0].toUpperCase() + MUSCLE_NAMES[m].slice(1) : ""}{say ? `${m ? ", " : ""}${say}` : ""}</small></div>
              <label className="gx-rest"><Timer aria-hidden /><select value={it.rest} onChange={(e) => change(i, { rest: Number(e.target.value) })} aria-label={`Rest after a set of ${it.lift}`}>{[...new Set([...RESTS, it.rest])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{clock(s)}</option>)}</select></label>
              <button type="button" className="act icon" aria-expanded={open} aria-label={`More for ${it.lift}`} onClick={() => setMenu(open ? "" : it.key)}><MoreHorizontal aria-hidden /></button></header>
            {open && <div className="gx-menu">
              <button type="button" disabled={!i} onClick={() => move(i, -1)}><ArrowUp aria-hidden /> Up</button><button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden /> Down</button>
              <button type="button" disabled={i === items.length - 1} aria-pressed={!!it.pair} onClick={() => { change(i, { pair: it.pair ? undefined : true }); setMenu(""); }}><Link2 aria-hidden /> {it.pair ? "Unpair" : "Superset with the next"}</button>
              <button type="button" onClick={() => { setNoting(it.key); setMenu(""); }}><StickyNote aria-hidden /> Note</button>
              {check && formFor(it.lift) && <button type="button" onClick={() => check(it.lift)}><Video aria-hidden /> Check my form</button>}
              {!did && <button type="button" onClick={() => { setAdding(i); setMenu(""); }}><Repeat2 aria-hidden /> Swap</button>}
              <button type="button" onClick={() => { set(items.filter((_, j) => j !== i)); setMenu(""); }}><Trash2 aria-hidden /> Remove{did ? " with its sets" : ""}</button>
            </div>}
            {(it.note || noting === it.key) && <input className="gx-note" value={it.note ?? ""} autoFocus={noting === it.key} maxLength={200} placeholder="Seat height, grip, how it felt" aria-label={`Note for ${it.lift}`} onBlur={() => setNoting("")} onChange={(e) => change(i, { note: e.target.value || undefined })} />}
            <table>
              <thead><tr><th scope="col">Set</th><th scope="col" className="was">Last time</th><th scope="col">kg</th><th scope="col">{it.secs ? "Seconds" : "Reps"}</th><th scope="col"><span className="sr-only">{tick ? "Done" : "Remove"}</span></th></tr></thead>
              <tbody>{it.sets.map((s, n) => {
                const before = lastSet(it.sets, n, was), no = it.sets.slice(0, n + 1).filter((x) => x.kind !== "w").length, name = `${it.lift}, set ${n + 1}`;
                return (
                  <tr key={n} className={s.at ? "did" : ""}>
                    <td><select className="gx-kind" value={s.kind ?? ""} aria-label={`${name}, kind`} title={KINDS.find(([k]) => k === (s.kind ?? ""))?.[1]} onChange={(e) => row(i, n, { kind: (e.target.value || undefined) as SetKind | undefined })}>{KINDS.map(([k, say, short]) => <option key={k} value={k} label={say}>{short || no}</option>)}</select><b aria-hidden>{KINDS.find(([k]) => k === s.kind)?.[2] || no}</b></td>
                    <td className="was">{before ? <button type="button" onClick={() => row(i, n, { kg: before.kg, ...(before.reps ? { reps: before.reps } : {}) })} aria-label={`${name}, use last time's ${before.kg} kg for ${before.reps}`}>{before.kg ? `${before.kg} kg` : "body"}{before.reps ? ` × ${before.reps}${it.secs ? " s" : ""}` : ""}</button> : "–"}</td>
                    <td><Num v={s.kg} set={(kg) => row(i, n, { kg })} label={`${name}, kilos`} max={600} hint={before ? String(before.kg) : "0"} /></td>
                    <td><Num v={s.reps} set={(reps) => row(i, n, { reps: reps || null })} label={`${name}, ${it.secs ? "seconds" : "reps"}`} max={it.secs ? 3600 : 200} whole hint={before?.reps ? String(before.reps) : "–"} /></td>
                    <td>{tick ? <button type="button" className="gx-tick" aria-pressed={!!s.at} aria-label={`${name} done`} onClick={() => tick(i, n)}><Check aria-hidden /></button> : <button type="button" className="gx-x" aria-label={`Remove ${name}`} onClick={() => (it.sets.length > 1 ? change(i, { sets: it.sets.filter((_, j) => j !== n) }) : set(items.filter((_, j) => j !== i)))}><X aria-hidden /></button>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
            <div className="gx-more"><button type="button" onClick={() => { change(i, { sets: [...it.sets, undone(it.sets[it.sets.length - 1])] }); }} disabled={it.sets.length >= 20}><Plus aria-hidden /> Add a set</button>{tick && it.sets.length > 1 && <button type="button" onClick={() => change(i, { sets: it.sets.slice(0, -1) })}>Remove the last</button>}</div>
          </section>
        );
      })}
      <button type="button" className="act gx-add" onClick={() => setAdding("new")} disabled={items.length >= 30}><Plus aria-hidden /> Add a lift</button>
      {adding !== "" && <Picker yours={yours} title={adding === "new" ? "Add a lift" : `Swap ${items[adding].lift} for`} close={() => setAdding("")} pick={(lift, on) => { if (adding === "new") set([...items, itemOf(lift, on)]); else { const x = itemOf(lift, on), old = items[adding]; set(items.map((y, j) => (j === adding ? { ...x, rest: old.rest, ...(old.pair ? { pair: true } : {}), sets: old.sets.map((s) => ({ ...(s.kind ? { kind: s.kind } : {}), kg: null, reps: s.reps })) } : y))); } setAdding(""); }} />}
    </div>
  );
}
