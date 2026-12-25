"use client";

import { useEffect, useRef } from "react";
import { useLive } from "@/lib/live";

/**
 * SAGE keeping its own time while it is open.
 *
 * Reminders already had this, because a reminder that waits for a cron is not
 * a reminder. Nothing else did: with no clock outside, briefings, alerts and
 * the calendar nudges ran twice a day at best, on a screen that was open the
 * whole time. The server stands aside if a real clock is running, and jobs are
 * claimed before they run, so several tabs are no worse than one.
 *
 * Pulse reports this as "while open", never as running. It stops when the
 * laptop shuts, which is exactly when it is needed.
 */

const EVERY_MS = 5 * 60_000;
/** Out of the way of a page that is still loading a dozen panels. */
const SETTLE_MS = 25_000;

export function AppClock() {
  const lastAt = useRef(0);

  const knock = () => {
    // Coming back to the tab asks again; five minutes is five minutes.
    if (Date.now() - lastAt.current < EVERY_MS - 10_000) return;
    lastAt.current = Date.now();
    void fetch("/api/pulse", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "beat" }),
    }).catch(() => {});
  };

  useEffect(() => {
    // Pretend the last knock was long enough ago that the first real one lands
    // once things have settled.
    const t = setTimeout(knock, SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  const settled = useRef(false);
  useLive(() => {
    // useLive fires once on mount; the timer above is that one.
    if (!settled.current) { settled.current = true; return; }
    knock();
  }, { everyMs: EVERY_MS, hiddenMs: 3 * EVERY_MS });

  return null;
}
