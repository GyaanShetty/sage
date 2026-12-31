"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import { ORDER } from "@/core/fitness/muscles";
import { CHANGE, minutesOf, ROUTINES, stepsOf, STRETCHES, type Routine } from "@/core/fitness/stretch";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { Lit } from "./figure";

const BEHIND = new Set<Muscle>(["trapezius", "upper-back", "triceps", "lower-back", "gluteal", "hamstring", "calves"]);
const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s));

/** One routine, start to finish: what to do, which side, how long is left, and what comes next. */
function Player({ of, close }: { of: Routine; close: () => void }) {
  const steps = stepsOf(of.of), box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0), [left, setLeft] = useState(steps[0].secs), [ready, setReady] = useState(CHANGE), [on, setOn] = useState(true), [kept, setKept] = useState<"" | "busy" | "yes" | "no">("");
  const spent = useRef(0), done = at >= steps.length, step = steps[Math.min(at, steps.length - 1)], next = steps[at + 1];
  const go = useCallback((n: number) => { const to = Math.max(0, Math.min(steps.length, n)); setAt(to); setReady(CHANGE); if (to < steps.length) setLeft(steps[to].secs); }, [steps]);
  const move = useRef(go); move.current = go;
  useEffect(() => { const d = box.current!; d.showModal(); return () => d.close(); }, []);
  // One tick a second. The seconds to change over run first, and are not part of the hold.
  useEffect(() => {
    if (!on || done) return;
    const t = setTimeout(() => {
      spent.current += 1;
      if (ready > 0) { if (ready === 1) sound.tick(); setReady(ready - 1); return; }
      if (left > 1) { setLeft(left - 1); return; }
      sound.chime(); move.current(at + 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [on, done, ready, left, at]);
  useEffect(() => {
    if (done || !on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null, live = true;
    void navigator.wakeLock.request("screen").then((l) => { if (live) lock = l; else void l.release(); }).catch(() => {});
    return () => { live = false; void lock?.release().catch(() => {}); };
  }, [done, on]);
  const keep = async () => {
    setKept("busy");
    const minutes = Math.max(1, Math.round(spent.current / 60));
    const r = await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entry: "workout", type: "Stretching", minutes, intensity: "easy", note: of.name }) }).then((x) => x.json()).catch(() => null);
    setKept(r?.ok ? "yes" : "no"); if (r?.ok) notifyDataChanged("health");
  };
  const lit = step.stretch.muscles;
  return (
    <dialog ref={box} className="ft-play" aria-label={`${of.name} stretches`} onCancel={(e) => { e.preventDefault(); close(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === " " && !(e.target as Element).closest("button")) { e.preventDefault(); setOn(!on); } }}>
      <button type="button" className="act icon ft-x" onClick={close} aria-label="Close"><X aria-hidden /></button>
      <ol className="ft-prog" aria-label={`${Math.min(at + 1, steps.length)} of ${steps.length}`}>{steps.map((s, i) => <li key={i} className={i < at ? "did" : ""} style={{ flexGrow: s.secs, "--p": i === at ? 1 - left / s.secs : 0 } as CSSProperties} />)}</ol>
      {done ? (
        <div className="ft-end"><h2>Done</h2><p>{clock(spent.current)}{spent.current < 60 ? " seconds" : ""} of {of.name.toLowerCase()}.</p>
          {kept === "yes" ? <p role="status">Logged with today&apos;s training.</p> : <button type="button" className="act go" disabled={kept === "busy"} onClick={() => void keep()}>Log it</button>}
          {kept === "no" && <p className="k-err" role="alert">That did not save. Try again.</p>}
          <button type="button" className="act" onClick={() => { spent.current = 0; setKept(""); setOn(true); go(0); }}>Once more</button></div>
      ) : (
        <div className="ft-now">
          <Lit of={lit} back={lit.length > 0 && BEHIND.has(lit[0])} />
          <div>
            <p className="ft-side-of">{ready > 0 ? "Get into place" : step.stretch.moving ? "Keep moving" : "Hold"}{step.side && `, ${step.side} side`}</p>
            <h2 aria-live="polite">{step.stretch.name}</h2>
            <p className="ft-clock" role="timer">{ready > 0 ? ready : clock(left)}</p>
            <p>{step.stretch.how}</p>
            <div className="ft-keys"><button type="button" className="act icon" onClick={() => go(at - 1)} disabled={!at} aria-label="Back"><ArrowLeft aria-hidden /></button><button type="button" className="act go" onClick={() => setOn(!on)}>{on ? <><Pause aria-hidden /> Pause</> : <><Play aria-hidden /> Carry on</>}</button><button type="button" className="act icon" onClick={() => go(at + 1)} aria-label="Next"><ArrowRight aria-hidden /></button></div>
            <p className="k-note">{next ? `Next, ${next.stretch.name.toLowerCase()}${next.side ? `, ${next.side}` : ""}` : "The last one"}</p>
          </div>
        </div>
      )}
    </dialog>
  );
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
      {play && <Player of={play} close={() => setPlay(null)} />}
    </div>
  );
}
