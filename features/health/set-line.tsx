"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { readSet, sayKg, type SetLog } from "@/core/health/lift";
import { sound } from "@/lib/sound";
import { useRest } from "./rest";
import type { GymState } from "./use-gym";
import "./gym.css";

/** "bench 80 x 5", and the rest clock that starts when you have racked it. */
export function SetLine({ gym }: { gym: GymState }) {
  const [text, setText] = useState(""), [wrong, setWrong] = useState(false);
  const [note, setNote] = useState<{ text: string; undo: SetLog[] } | null>(null);
  const rest = useRest();
  const last = gym.log[gym.log.length - 1]?.lift;
  const set = readSet(text, gym.known.map((l) => l.name), last);

  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 8000); return () => clearTimeout(t); }, [note]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!set) { setWrong(!!text.trim()); return; }
    const at = Date.now(), best = gym.best(set);
    const next = [...gym.log, ...Array.from({ length: set.sets }, (_, i): SetLog => ({ lift: set.lift, kg: set.kg, reps: set.reps, at: new Date(at + i).toISOString() }))];
    setNote({ text: best ? `New best, ${set.lift.toLowerCase()}: ${sayKg(set.kg)} for ${set.reps}` : `${set.lift}, ${sayKg(set.kg)} for ${set.reps}${set.sets > 1 ? `, ${set.sets} sets` : ""}`, undo: gym.log });
    if (best) sound.success(); else sound.tick();
    gym.save(next);
    setText(""); setWrong(false); rest.start();
  };

  return (
    <div className="gym-line">
      <form onSubmit={add}>
        <input className="fld" value={text} onChange={(e) => { setText(e.target.value); setWrong(false); }} placeholder={last ? `Another ${last.toLowerCase()}, like: 80 x 5` : "Type a set, like: bench 80 x 5"} aria-label="Type a set" autoComplete="off" disabled={!gym.ready} />
        <button className="act go" type="submit" disabled={!gym.ready || !text.trim()}><Plus aria-hidden /> Set</button>
      </form>
      <div className="gym-say" aria-live="polite">
        {gym.state === "failed" ? <p className="k-err">Not saved. The sets are only on this page. <button onClick={gym.retry}>Try again</button></p>
          : wrong ? <p className="k-err">Name, weight, reps. Like: bench 80 x 5</p>
          : text.trim() && set ? <p>{set.lift}, {sayKg(set.kg)}, {set.reps} rep{set.reps === 1 ? "" : "s"}{set.sets > 1 ? `, ${set.sets} sets` : ""}</p>
          : note ? <p className="new">{note.text} <button onClick={() => { gym.save(note.undo); setNote(null); rest.stop(); }}>Undo</button></p> : null}
      </div>
      {rest.bar}
    </div>
  );
}
