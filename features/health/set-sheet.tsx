"use client";

import { Minus, Plus, X } from "lucide-react";
import { sayKg, type SetLog } from "@/core/health/lift";
import { sound } from "@/lib/sound";
import type { GymState } from "./use-gym";

const sayWas = (l: { kg: number; reps: number | null; sets: number }) => `${sayKg(l.kg)}${l.reps ? ` for ${l.reps}` : ""}`;

/** Today, one table for each lift, every number still changeable. */
export function SetSheet({ gym }: { gym: GymState }) {
  const names = [...new Set(gym.log.map((s) => s.lift))];
  const change = (s: SetLog, by: Partial<SetLog>) => gym.save(gym.log.map((x) => (x === s ? { ...x, ...by } : x)));
  if (!names.length) return <p className="k-note">{gym.ready ? "No sets yet today. Type one above and it lands here, on the figure and in your bests." : gym.failed ? "The gym log did not load. It is asked again by itself." : "Reading the gym log"}</p>;
  return (
    <div className="gym-lifts">
      {names.map((name) => {
        const sets = gym.log.filter((s) => s.lift === name), was = gym.known.find((l) => l.name === name), top = Math.max(...sets.map((s) => s.kg));
        const best = was?.best && top > was.best.kg;
        const again = () => { sound.tick(); gym.save([...gym.log, { ...sets[sets.length - 1], at: new Date().toISOString() }]); };
        return (
          <section className="gym-lift" key={name}>
            <header><h3>{name}</h3>{best ? <span className="best">New best, was {sayKg(was!.best!.kg)}</span> : was && <span>Last time {sayWas(was.last)}</span>}</header>
            <table>
              <thead><tr><th>Set</th><th>Weight</th><th>Reps</th><th><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {sets.map((s, i) => (
                  <tr key={s.at}>
                    <td>{i + 1}</td>
                    <td><span className="gym-step"><button className="sq" onClick={() => change(s, { kg: Math.max(0, s.kg - 2.5) })} aria-label={`Set ${i + 1}, 2.5 kg less`}><Minus aria-hidden /></button><output>{s.kg || "–"}</output><button className="sq" onClick={() => change(s, { kg: Math.min(600, s.kg + 2.5) })} aria-label={`Set ${i + 1}, 2.5 kg more`}><Plus aria-hidden /></button></span></td>
                    <td><span className="gym-step"><button className="sq" onClick={() => change(s, { reps: Math.max(1, s.reps - 1) })} aria-label={`Set ${i + 1}, one rep fewer`}><Minus aria-hidden /></button><output>{s.reps}</output><button className="sq" onClick={() => change(s, { reps: Math.min(200, s.reps + 1) })} aria-label={`Set ${i + 1}, one rep more`}><Plus aria-hidden /></button></span></td>
                    <td><button className="sq" onClick={() => gym.save(gym.log.filter((x) => x !== s))} aria-label={`Remove set ${i + 1} of ${name}`}><X aria-hidden /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="act" onClick={again}><Plus aria-hidden /> Same again</button>
          </section>
        );
      })}
    </div>
  );
}
