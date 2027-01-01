"use client";

import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import { ORDER } from "@/core/fitness/muscles";
import { CHANGE, minutesOf, ROUTINES, stepsOf, STRETCHES, type Routine } from "@/core/fitness/stretch";
import { sound } from "@/lib/sound";
import { Lit } from "./figure";
import { Player } from "./player";

const BEHIND = new Set<Muscle>(["trapezius", "upper-back", "triceps", "lower-back", "gluteal", "hamstring", "calves"]);

function Stretch({ of, close }: { of: Routine; close: () => void }) {
  const list = useMemo(() => stepsOf(of.of), [of]), steps = useMemo(() => list.map((s) => ({ name: s.stretch.name, side: s.side, how: s.stretch.how, secs: s.secs, rest: CHANGE, doing: s.stretch.moving ? "Keep moving" : "Hold" })), [list]);
  return <Player name={of.name} label={`${of.name} stretches`} steps={steps} log={{ type: "Stretching", intensity: "easy", note: of.name }} close={close}
    art={(at) => { const lit = list[at].stretch.muscles; return <Lit of={lit} back={lit.length > 0 && BEHIND.has(lit[0])} />; }} />;
}

export function Stretching() {
  const [play, setPlay] = useState<Routine | null>(null), [m, setM] = useState<Muscle | "">("");
  const list = m ? STRETCHES.filter((s) => s.muscles.includes(m)) : STRETCHES;
  return (
    <div className="ft-stretch">
      <ul className="ft-routines">{ROUTINES.map((r) => { const lit = [...new Set(r.of.flatMap((id) => STRETCHES.find((s) => s.id === id)!.muscles))]; return (
        <li key={r.id}><button type="button" onClick={() => { sound.tick(); setPlay(r); }}><Lit of={lit} back={r.id === "desk" || r.id === "shoulders" || r.id === "sleep"} /><span><b>{r.name}</b><small>{r.when}</small><em>{minutesOf(r.of)} min, {r.of.length} stretches</em></span><Play aria-hidden /></button></li>); })}</ul>
      <section>
        <header className="k-h"><h2>Every stretch</h2><label className="ft-sel"><span className="sr-only">Show only</span><select className="fld" value={m} onChange={(e) => setM(e.target.value as Muscle | "")}><option value="">The whole body</option>{ORDER.map((x) => <option key={x} value={x}>{MUSCLE_NAMES[x]}</option>)}</select></label></header>
        <ul className="ft-st wide">{list.map((s) => <li key={s.id}><b>{s.name}</b><span>{s.secs} s{s.each ? " a side" : ""}</span><p>{s.how}</p></li>)}</ul>
      </section>
      <p className="ft-foot">A stretch should pull and never hurt. Breathe out as you go in, and stop short of pain. If something is injured, ask a physiotherapist before stretching it.</p>
      {play && <Stretch of={play} close={() => setPlay(null)} />}
    </div>
  );
}
