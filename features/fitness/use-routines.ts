"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fold, NONE, type Live, type Routines } from "@/core/fitness/routines";
import type { GymState, More } from "@/features/health/use-gym";
import { useFeed } from "@/lib/feed";

/** Your routines. A change shows at once and is put back if it doesn't save. */
export function useRoutines() {
  const feed = useFeed<Routines>("/api/fitness/routines", { scopes: ["routines"] }), [mine, setMine] = useState<Routines | null>(null), [wrong, setWrong] = useState("");
  const now = mine ?? feed.data ?? NONE, held = useRef(now); held.current = now;
  const save = useCallback(async (next: Routines): Promise<boolean> => {
    const was = held.current; setMine(next); setWrong("");
    const r = await fetch("/api/fitness/routines", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setMine(was); setWrong("That did not save. Try it again."); }
    return !!r?.ok;
  }, []);
  // Something else changed them, the chat say, so what is held here is old.
  useEffect(() => { if (feed.at) setMine(null); }, [feed.at]);
  return { ready: !!feed.data, failed: feed.failed && !feed.data, ...now, save, wrong };
}
export type RoutineState = ReturnType<typeof useRoutines>;

const KEPT = "sage-workout";
const read = (): Live | null => { try { const l = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Live | null; return l?.items && l.start && l.day ? l : null; } catch { return null; } };
/**
 * The workout under way. It is kept in this browser, so closing the page in
 * the middle of a set loses nothing, and every set that is ticked goes into
 * the day's log there and then.
 */
export function useLive(gym: GymState) {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => { setLive(read()); const f = (e: StorageEvent) => { if (e.key === KEPT) setLive(read()); }; addEventListener("storage", f); return () => removeEventListener("storage", f); }, []);
  const keep = (next: Live | null) => { setLive(next); try { if (next) localStorage.setItem(KEPT, JSON.stringify(next)); else localStorage.removeItem(KEPT); } catch { /* a full or blocked store only costs the draft */ } };
  /** Past midnight the sets still belong to the day it began. */
  const logOn = (day: string) => (day === gym.today ? gym.log : gym.sessions.find((s) => s.day === day && s.log)?.log ?? []);
  const change = (next: Live, more?: More) => {
    const was = live, log = logOn(next.day), now = fold(log, was, next); keep(next);
    // Until the day has loaded there is nothing to add to. It goes in below, once it has.
    if (!gym.ready) return;
    if (more || JSON.stringify(now) !== JSON.stringify(log)) void gym.saveDay(next.day, now, { ...(now.length ? { name: next.name, start: next.start } : {}), ...more });
  };
  // Sets ticked where there was no signal, or before the page had loaded.
  useEffect(() => { if (!gym.ready || !live) return; const log = logOn(live.day), now = fold(log, live, live); if (now.length > log.length) void gym.saveDay(live.day, now, { name: live.name, start: live.start }); }, [gym.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    live, change, start: (l: Live) => keep(l),
    finish: (l: Live, note: string): boolean => { if (!gym.ready) return false; change(l, note ? { note } : {}); keep(null); return true; },
    /** Throws the workout away and takes its sets back out of the day. */
    drop: () => { if (live) { const log = logOn(live.day), now = fold(log, live, null); if (now.length !== log.length) void gym.saveDay(live.day, now, now.length ? { name: "" } : {}); } keep(null); },
  };
}
export type LiveState = ReturnType<typeof useLive>;
