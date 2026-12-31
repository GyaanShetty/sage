"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const load = () => import("./later-all");
const All = dynamic(load, { ssr: false });

/** What somebody might press before the rest has arrived. */
const HEARD = ["sage:engage-voice", "sage:replay-brief", "sage:highlight", "sage:action", "sage:ambient-now", "sage:voice-more"] as const;

/**
 * Voice, gestures, toasts, the idle clock: everything that waits on something
 * else happening first. It is a good third of the app's code and none of it is
 * on the page, so it comes once the page is up. Asked for sooner, it comes at
 * once and is told what it missed.
 */
export function Later() {
  const [on, setOn] = useState(false), missed = useRef<{ type: string; detail: unknown }[]>([]);
  useEffect(() => {
    if (on) return;
    const hear = (e: Event) => { missed.current.push({ type: e.type, detail: (e as CustomEvent).detail }); setOn(true); };
    HEARD.forEach((k) => window.addEventListener(k, hear));
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 1)), start = () => idle(() => setOn(true), { timeout: 2500 });
    const wait = window.setTimeout(start, 900);
    return () => { HEARD.forEach((k) => window.removeEventListener(k, hear)); window.clearTimeout(wait); };
  }, [on]);
  return on ? <All missed={missed.current} /> : null;
}
