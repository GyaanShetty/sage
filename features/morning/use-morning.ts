"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { newRun, tidyRun, type Put, type Run, type StepId } from "@/core/morning";
import type { Morning } from "@/core/morning/store";
import { addDays } from "@/core/habits";
import { tzDay } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";

const send = (method: string, body: object) => fetch("/api/morning", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; data?: unknown } | null>;

/** The morning, kept on the server so a phone can carry on what a laptop began, and the clock that runs on it. */
export function useMorning() {
  const feed = useFeed<Morning>("/api/morning", { everyMs: 5 * 60_000 }), server = feed.old ? null : feed.data;
  const [run, setRun] = useState<Run>(() => newRun(tzDay())), [setup, setSetup] = useState<Put[] | null>(null), [wrong, setWrong] = useState("");
  const [running, setRunning] = useState(false), [now, setNow] = useState<Date | null>(null), [extra, setExtra] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve()), busy = useRef(0), step = useRef<StepId | null>(null), live = useRef(run);
  /** Seconds counted here and not yet told to the server. */
  const held = useRef(0);
  live.current = run;

  // What the server has is taken unless something said here is still on its way to it.
  useEffect(() => { if (server && !busy.current) { setRun(server.run); setSetup((s) => s ?? server.setup); } }, [server]);
  useEffect(() => { if (feed.failed && !server && !setup) setWrong("Your morning could not be read. It is asked for again by itself."); else if (server) setWrong(""); }, [feed.failed, server]); // eslint-disable-line react-hooks/exhaustive-deps

  // One at a time and in order: each is laid over what the one before left.
  const change = useCallback((body: object) => {
    live.current = tidyRun(live.current, body); setRun(live.current); busy.current++;
    queue.current = queue.current.then(() => send("POST", body)).then((r) => { busy.current--; setWrong(r?.ok ? "" : "That was not saved. Check the connection; what you see here is only on this screen."); if (r?.ok && "ended" in body) notifyDataChanged("notes"); });
  }, []);
  const settle = useCallback(() => { const sec = Math.round(held.current); held.current = 0; setExtra(0); if (sec > 0 && step.current) change({ spent: { id: step.current, sec } }); }, [change]);

  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!running) return;
    let was = performance.now();
    const t = setInterval(() => { const n = performance.now(); if (!document.hidden) { held.current += (n - was) / 1000; setExtra(held.current); if (held.current >= 30) settle(); } was = n; }, 1000);
    window.addEventListener("pagehide", settle);
    return () => { clearInterval(t); window.removeEventListener("pagehide", settle); settle(); };
  }, [running, settle]);

  const at = useCallback((id: StepId) => { if (step.current !== id) { settle(); step.current = id; } }, [settle]);
  const begin = () => { if (!live.current.began) change({ began: new Date().toISOString() }); setRunning(true); };
  const today = tzDay();
  const past = useMemo(() => { const by = new Map((server?.past ?? []).map((p) => [p.day, p])); return Array.from({ length: 35 }, (_, i) => { const day = addDays(today, i - 34); return by.get(day) ?? { day, minutes: 0, ended: false }; }); }, [server, today]);
  const took = (server?.past ?? []).filter((p) => p.ended && p.minutes).map((p) => p.minutes).sort((a, b) => a - b);

  return {
    run, setup, wrong, running, now, change, at, past,
    spent: step.current ? { ...run.spent, [step.current]: (run.spent[step.current] ?? 0) + extra } : run.spent,
    streak: (server?.streak ?? 0) + (run.ended && !server?.run.ended ? 1 : 0), usual: took.length ? took[Math.floor(took.length / 2)] : 0,
    toggle: () => (running ? setRunning(false) : begin()),
    finish: (id: StepId, last: boolean) => { settle(); if (!live.current.began) begin(); change({ finish: id, ...(last ? { ended: new Date().toISOString() } : {}) }); if (last) setRunning(false); },
    undo: (id: StepId) => change({ undo: id }),
    reset: () => { held.current = 0; setExtra(0); setRunning(false); change({ reset: true }); },
    arrange: async (steps: Put[]) => { const was = setup; setSetup(steps); const r = await send("PUT", { steps }); if (r?.ok) setSetup(r.data as Put[]); else { setSetup(was); setWrong("The new order was not saved. Try it again."); } return !!r?.ok; },
  };
}
