"use client";

import { useEffect, useState } from "react";
import type { Pulse } from "@/core/ops/pulse-read";

/**
 * One reading, shared.
 *
 * The strip under every page and the banner on the dashboard both want to know
 * the same thing, and it changes about once a month. Each asking for itself
 * would be two copies of the most expensive small question in the app.
 */

const FRESH_MS = 5 * 60_000;
let held: { at: number; pulse: Pulse | null; failed: boolean } | null = null;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();

async function ask(): Promise<void> {
  const j = await fetch("/api/pulse", { cache: "no-store", signal: AbortSignal.timeout(15_000) })
    .then((r) => r.json()).catch(() => null);
  held = { at: Date.now(), pulse: j?.ok ? (j.data as Pulse) : null, failed: !j?.ok };
  for (const l of listeners) l();
}

/** The Pulse page has just read it; the strip should not disagree with it. */
export function sharePulse(pulse: Pulse): void {
  held = { at: Date.now(), pulse, failed: false };
  for (const l of listeners) l();
}

export function usePulse(delayMs = 4000): { pulse: Pulse | null; failed: boolean } {
  const [, redraw] = useState(0);

  useEffect(() => {
    const onChange = () => redraw((n) => n + 1);
    listeners.add(onChange);

    const refresh = () => {
      if (document.hidden || (held && Date.now() - held.at < FRESH_MS)) return;
      asking ??= ask().finally(() => { asking = null; });
    };
    // Late, because nothing about it is urgent and a page is still loading.
    const first = setTimeout(refresh, delayMs);
    const again = setInterval(refresh, FRESH_MS);
    return () => { listeners.delete(onChange); clearTimeout(first); clearInterval(again); };
  }, [delayMs]);

  return { pulse: held?.pulse ?? null, failed: held?.failed ?? false };
}
