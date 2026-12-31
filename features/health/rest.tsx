"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { sound } from "@/lib/sound";
import "./gym.css";

/** The clock between two sets. It starts when you have racked it, and says when to go. */
export function useRest(): { start: (secs?: number) => void; stop: () => void; bar: ReactNode } {
  const [run, setRun] = useState<{ until: number; of: number } | null>(null), [now, setNow] = useState(0);
  const left = run === null ? null : Math.max(0, Math.ceil((run.until - now) / 1000)), rang = useRef(false);
  useEffect(() => {
    if (run === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [run]);
  useEffect(() => {
    if (left !== 0) { rang.current = false; return; }
    if (!rang.current) { rang.current = true; sound.chime(); }
    const t = setTimeout(() => setRun(null), 6000);
    return () => clearTimeout(t);
  }, [left]);
  const start = useCallback((secs = 120) => { const at = Date.now(); setNow(at); setRun({ until: at + secs * 1000, of: secs }); }, []), stop = useCallback(() => setRun(null), []);
  return {
    start, stop,
    bar: run !== null && left !== null && (
      <div className={`gym-rest${left ? "" : " up"}`}>
        <i style={{ width: `${Math.min(100, (left / run.of) * 100)}%` }} aria-hidden />
        <span role="timer">{left ? <>Rest <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b></> : <b>Go</b>}</span>
        <button type="button" onClick={() => { const at = Date.now(); setNow(at); setRun((r) => ({ until: Math.max(r?.until ?? 0, at) + 30_000, of: r?.of ?? 120 })); }}>+30 s</button>
        <button type="button" onClick={stop}>Skip</button>
      </div>
    ),
  };
}
