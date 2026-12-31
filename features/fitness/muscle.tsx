"use client";

import { useState } from "react";
import { ChevronDown, Dumbbell, Sparkles } from "lucide-react";
import type { Muscle, Session } from "@/core/health/lift";
import { KITS, movesFor, sayReps, type Kit } from "@/core/fitness/moves";
import { GUIDE } from "@/core/fitness/muscles";
import { trend } from "@/core/fitness/plan";
import { stretchesFor } from "@/core/fitness/stretch";
import { askSage } from "@/features/ask/store";

const sets = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
/** One muscle: what it is, on the old plate, and how your week with it is going. */
export function MuscleCard({ m, done, sessions, today }: { m: Muscle; done: number; sessions: Session[]; today: string }) {
  const g = GUIDE[m], [lo, hi] = g.week, weeks = today ? trend(sessions, today, m) : [], top = Math.max(hi, ...weeks.map((w) => w.sets));
  return (
    <section className="ft-card" aria-live="polite">
      <div className="ft-plate" key={m}>
        {/* eslint-disable-next-line @next/next/no-img-element -- one small picture, already the right format */}
        <img src={`/muscles/${g.plate}.webp`} alt={`Engraving of the ${g.name.toLowerCase()}`} style={{ objectPosition: `${g.at[0]}% ${g.at[1]}%`, transformOrigin: `${g.at[0]}% ${g.at[1]}%`, scale: String(g.at[2]) }} />
        <div><h2>{g.name}</h2><p><span lang="la">{g.latin}</span><small>Gray&apos;s Anatomy, 1918</small></p></div>
      </div>
      <div className="ft-what">
        <p className="ft-does">{g.does}</p>
        <p>{g.build}</p>
        <dl><div><dt>Parts</dt><dd>{g.parts.join(". ")}.</dd></div><div><dt>Common mistake</dt><dd>{g.miss}</dd></div></dl>
      </div>
      <div className="ft-week">
        <p><b>{sets(done)}</b> <span>of {lo} to {hi} hard sets in the last seven days</span></p>
        <div className="ft-bars" role="img" aria-label={`Sets a week, oldest first: ${weeks.map((w) => sets(w.sets)).join(", ")}`}>
          <u style={{ bottom: `${(lo / top) * 100}%`, height: `${((hi - lo) / top) * 100}%` }} />
          {weeks.map((w, i) => <i key={w.at} className={i === weeks.length - 1 ? "now" : ""} style={{ height: `${Math.max(2, (w.sets / top) * 100)}%` }} />)}
        </div>
        <small>Ten weeks. The band is what it wants.</small>
      </div>
      <button type="button" className="act" onClick={() => askSage({ say: `How should I train my ${g.name.toLowerCase()} this week, given what I have done?` })}><Sparkles aria-hidden /> Ask about your {g.name.toLowerCase()}</button>
    </section>
  );
}

/** Every way to build it with what you have, best first. */
export function HowTo({ m, kit, setKit, log }: { m: Muscle; kit: Kit; setKit: (k: Kit) => void; log: (name: string) => void }) {
  const list = movesFor(m, kit), [open, setOpen] = useState<string | null>(null), g = GUIDE[m], st = stretchesFor(m).slice(0, 4);
  return (
    <div className="ft-how">
      <section>
        <header className="k-h"><h2>Build your {g.name.toLowerCase()}</h2><div className="pick" role="group" aria-label="What you have">{KITS.map(([k, name]) => <button key={k} type="button" aria-pressed={kit === k} onClick={() => setKit(k)}>{name}</button>)}</div></header>
        <ul className="ft-moves">
          {list.map((x) => (
            <li key={x.name} className={open === x.name ? "open" : ""}>
              <button type="button" aria-expanded={open === x.name} onClick={() => setOpen(open === x.name ? null : x.name)}><b>{x.name}</b><span>{x.sets} sets of {sayReps(x)}</span><ChevronDown aria-hidden /></button>
              {open === x.name && <div><p>{x.how}</p><p><b>Avoid</b> {x.miss}</p><button type="button" className="act" onClick={() => log(x.name)}><Dumbbell aria-hidden /> Add to a workout</button></div>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <header className="k-h"><h2>Stretch it</h2></header>
        <ul className="ft-st">{st.map((s) => <li key={s.id}><b>{s.name}</b><span>{s.secs} s{s.each ? " a side" : ""}</span><p>{s.how}</p></li>)}</ul>
      </section>
    </div>
  );
}
