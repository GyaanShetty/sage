"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

/** One thing to do. `rest` runs before it and is not part of it. */
export interface Cue {
  name: string; side: string; how: string; secs: number; rest: number; /** "Hold", "Keep moving", and so on. */ doing: string;
  /** Which set this is, when there is more than one. */ of?: string;
  /** For a slow set: where in it you are, this many seconds in. */ beat?: (gone: number) => { rep: number; cue: string; left: number } | null; reps?: number;
}
const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s));

/** One routine, start to finish: what to do, which side, how long is left, and what comes next. */
export function Player({ name, label, steps, art, log, close }: { name: string; label: string; steps: Cue[]; art: (at: number) => ReactNode; log: { type: string; intensity: string; note: string }; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0), [left, setLeft] = useState(steps[0].secs), [ready, setReady] = useState(steps[0].rest), [on, setOn] = useState(true), [kept, setKept] = useState<"" | "busy" | "yes" | "no">("");
  const spent = useRef(0), done = at >= steps.length, step = steps[Math.min(at, steps.length - 1)], next = steps[at + 1];
  const go = useCallback((n: number) => { const to = Math.max(0, Math.min(steps.length, n)); setAt(to); if (to < steps.length) { setReady(steps[to].rest); setLeft(steps[to].secs); } }, [steps]);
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
    const r = await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entry: "workout", minutes, ...log }) }).then((x) => x.json()).catch(() => null);
    setKept(r?.ok ? "yes" : "no"); if (r?.ok) notifyDataChanged("health");
  };
  const beat = ready > 0 ? null : step.beat?.(step.secs - left) ?? null, side = step.side && `, ${step.side} side`;
  return (
    <dialog ref={box} className="ft-play" aria-label={label} onCancel={(e) => { e.preventDefault(); close(); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(at + 1); else if (e.key === "ArrowLeft") go(at - 1); else if (e.key === " " && !(e.target as Element).closest("button")) { e.preventDefault(); setOn(!on); } }}>
      <button type="button" className="act icon ft-x" onClick={close} aria-label="Close"><X aria-hidden /></button>
      <ol className="ft-prog" aria-label={`${Math.min(at + 1, steps.length)} of ${steps.length}`}>{steps.map((s, i) => <li key={i} className={i < at ? "did" : ""} style={{ flexGrow: s.secs, "--p": i === at ? 1 - left / s.secs : 0 } as CSSProperties} />)}</ol>
      {done ? (
        <div className="ft-end"><h2>Done</h2><p>{clock(spent.current)}{spent.current < 60 ? " seconds" : ""} of {name.toLowerCase()}.</p>
          {kept === "yes" ? <p role="status">Logged with today&apos;s training.</p> : <button type="button" className="act go" disabled={kept === "busy"} onClick={() => void keep()}>Log it</button>}
          {kept === "no" && <p className="k-err" role="alert">That did not save. Try again.</p>}
          <button type="button" className="act" onClick={() => { spent.current = 0; setKept(""); setOn(true); go(0); }}>Once more</button></div>
      ) : (
        <div className="ft-now">
          {art(at)}
          <div>
            <p className="ft-side-of">{ready > 10 ? "Rest" : ready > 0 ? "Get into place" : step.doing}{side}{step.of && `, ${step.of}`}</p>
            <h2 aria-live="polite">{step.name}</h2>
            <p className="ft-clock" role="timer">{ready > 0 ? ready : beat ? <>{beat.left}<small>{beat.cue}<br />rep {beat.rep} of {step.reps}</small></> : clock(left)}</p>
            <p>{step.how}</p>
            <div className="ft-keys"><button type="button" className="act icon" onClick={() => go(at - 1)} disabled={!at} aria-label="Back"><ArrowLeft aria-hidden /></button><button type="button" className="act go" onClick={() => setOn(!on)}>{on ? <><Pause aria-hidden /> Pause</> : <><Play aria-hidden /> Carry on</>}</button><button type="button" className="act icon" onClick={() => go(at + 1)} aria-label="Next"><ArrowRight aria-hidden /></button>{ready > 10 && <button type="button" className="act" onClick={() => setReady(0)}>Skip the rest</button>}</div>
            <p className="k-note">{next ? `Next, ${next.name.toLowerCase()}${next.side ? `, ${next.side}` : ""}` : "The last one"}</p>
          </div>
        </div>
      )}
    </dialog>
  );
}
