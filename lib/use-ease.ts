"use client";

import { useSyncExternalStore } from "react";
import { EASE_EVENT, EASE_FLAGS, EASE_KEY, EASY, easeFrom, type Ease } from "@/lib/ease";

let raw: string | null = null, held: Ease = EASY;
function read(): Ease {
  let now: string | null = null;
  try { now = localStorage.getItem(EASE_KEY); } catch { /* this visit only */ }
  if (now !== raw) { raw = now; held = easeFrom(now); }
  return held;
}

export function setEase(change: Partial<Ease>): void {
  const next = { ...read(), ...change }, h = document.documentElement;
  raw = JSON.stringify(next); held = next;
  try { localStorage.setItem(EASE_KEY, raw); } catch { /* this visit only */ }
  if (next.size === "m") h.removeAttribute("data-size"); else h.setAttribute("data-size", next.size);
  for (const f of EASE_FLAGS) h.toggleAttribute(`data-${f}`, next[f]);
  window.dispatchEvent(new Event(EASE_EVENT));
}
const hear = (f: () => void) => { window.addEventListener(EASE_EVENT, f); return () => window.removeEventListener(EASE_EVENT, f); };
export const useEase = (): Ease => useSyncExternalStore(hear, read, () => EASY);
