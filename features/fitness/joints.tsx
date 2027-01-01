"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, Plus } from "lucide-react";
import { beat, drillAt, JOINT_RULES, JOINT_SOURCES, JOINT_STOP, jointAt, JOINTS, lastOf, LEVELS, levelsOf, minutesOf, MIXES, noteOf, readyOf, sayDrill, sayTempo, stepsOf, TYPE, type Drill, type JointId, type Level } from "@/core/fitness/joints";
import type { GymState } from "@/features/health/use-gym";
import { sound } from "@/lib/sound";
import { Jointed } from "./figure";
import { From, Sources } from "./good";
import { Player } from "./player";

interface Set { name: string; note: string; level: Level; of: string[]; joints: JointId[] }
const DOING: Record<Drill["sort"], string> = { move: "Keep moving", hold: "Hold", slow: "Slowly", quick: "Quick and light" };
const ABOUT: Record<Level, string> = { start: "Move it, then hold it still under load. Any day.", load: "Slow and heavy. This is what a tendon grows from.", spring: "Quick again: hops, catches and carries." };
const UP: Record<Level, string> = { start: "Go to Load when every hold is steady on both sides, two sessions running.", load: "Go to Spring when you have added weight for a month and it feels fine the morning after.", spring: "Keep one Load day a week. Spring alone lets the strength slip." };
const HARD: Record<Level, string> = { start: "easy", load: "moderate", spring: "hard" };

function Session({ of, close }: { of: Set; close: () => void }) {
  const steps = useMemo(() => stepsOf(of.of).map(({ drill: d, side, set, secs, rest }) => ({
    name: d.name, side, how: d.how, secs, rest, doing: DOING[d.sort], ...(d.sets > 1 ? { of: `set ${set} of ${d.sets}` } : {}), ...(d.reps ? { reps: d.reps, beat: (gone: number) => beat(d, gone) } : {}),
  })), [of]);
  return <Player name={of.name} label={of.name} steps={steps} art={() => <Jointed on={of.joints} />} log={{ type: TYPE, intensity: HARD[of.level], note: of.note }} close={close} />;
}

/** Ankles, knees, wrists and the rest: a set for each, in three steps, and what the trials found. */
export function Joints({ gym, log }: { gym: GymState; log: (lift: string) => void }) {
  const [id, setId] = useState<JointId>("ankle"), [chose, setChose] = useState<Level | null>(null), [play, setPlay] = useState<Set | null>(null);
  useEffect(() => { const read = () => { const q = jointAt(new URLSearchParams(location.search).get("joint") ?? ""); if (q) { setId(q.id); setChose(null); } }; read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read); }, []);
  const last = useMemo(() => new Map(JOINTS.map((j) => [j.id, lastOf(gym.sessions, j.id)])), [gym.sessions]);
  const j = jointAt(id)!, levels = levelsOf(j), was = last.get(id) ?? null, now = readyOf(was, gym.today);
  // Opens on what you did last, or on Start on a day it should rest.
  const level = chose && levels.includes(chose) ? chose : now.rest || !was || !levels.includes(was.level) ? "start" : was.level, ids = j.sets[level]!;
  const pick = (x: JointId) => { sound.tick(); setId(x); setChose(null); history.replaceState(null, "", `/fitness?joint=${x}`); };
  const start = (s: Set) => { sound.tick(); setPlay(s); };
  return (
    <>
      <div className="ft-anat">
        <Jointed on={[id]} pick={pick} say={(x) => { const l = last.get(x); return !gym.ready ? "" : l ? LEVELS.find(([k]) => k === l.level)![1] : "New"; }} />
        <section className="ft-jcard" aria-live="polite">
          <header><h2>{j.name}</h2><p>{j.kind}</p></header>
          <p className="ft-does">{j.does}</p>
          <dl><div><dt>Tendons</dt><dd>{j.cords}</dd></div><div><dt>Try this</dt><dd>{j.test}</dd></div><div><dt>Good is</dt><dd>{j.good}</dd></div></dl>
          <div className="pick" role="group" aria-label="Which set">{LEVELS.filter(([l]) => levels.includes(l)).map(([l, n]) => <button key={l} type="button" aria-pressed={level === l} onClick={() => { sound.tick(); setChose(l); }}>{n}</button>)}</div>
          <p>{ABOUT[level]}</p>
          <button type="button" className="act go" onClick={() => start({ name: `${j.name}, ${level}`, note: noteOf(j, level), level, of: ids, joints: [id] })}><Play aria-hidden /> Begin, {minutesOf(ids)} min</button>
          {gym.ready ? <p className="k-note" role="status">{now.say}</p> : gym.failed && <p className="k-note">Your training did not load, so this can&apos;t say when you last did it.</p>}
        </section>
      </div>
      <section>
        <header className="k-h"><h2>{LEVELS.find(([l]) => l === level)![1]}, for your {j.many}</h2></header>
        <ol className="ft-drills">{ids.map(drillAt).map((d) => (
          <li key={d.id}>
            <div><b>{d.name}</b><span>{sayDrill(d)}{d.tempo && <small>{sayTempo(d)}</small>}</span></div>
            <p>{d.how}</p>
            <p className="ft-next"><span>Too easy?</span> {d.next}</p>
            <div>{d.kit ? <small>Needs {d.kit}</small> : <small>No kit</small>}{d.sort !== "move" && gym.today && <button type="button" className="ft-link" onClick={() => log(d.name)} aria-label={`Put ${d.name} in a workout`}><Plus aria-hidden /> Put in a workout</button>}</div>
          </li>))}</ol>
        <p className="ft-up">{UP[level]}</p>
      </section>
      <section className="ft-mixes">
        <header className="k-h"><h2>More than one joint</h2></header>
        <ul>{MIXES.map((m) => <li key={m.id}><button type="button" onClick={() => start({ name: m.name, note: m.name, level: m.level, of: m.of, joints: m.joints })}><Jointed on={m.joints} /><span><b>{m.name}</b><small>{m.when}</small><em>{minutesOf(m.of)} min, {m.of.length} exercises</em></span><Play aria-hidden /></button></li>)}</ul>
      </section>
      <section><header className="k-h"><h2>How tendons get stronger</h2></header>
        <ol className="ft-rules">{JOINT_RULES.map((r) => <li key={r.title}><h3>{r.title}</h3><p>{r.text}{r.from?.map((f) => <From key={f} id={f} of={JOINT_SOURCES} />)}</p></li>)}</ol></section>
      <section><header className="k-h"><h2>See a physiotherapist or a doctor first if</h2></header><ul className="ft-stop ft-see">{JOINT_STOP.map((s) => <li key={s}>{s}</li>)}</ul></section>
      <Sources of={JOINT_SOURCES} also="This is training, not treatment, and the checks are not a diagnosis." />
      {play && <Session of={play} close={() => setPlay(null)} />}
    </>
  );
}
