"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { isBest, lifts, sessionOf, type Session, type SetLog } from "@/core/health/lift";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";

interface Gym { today: string; sessions: Session[] }

/**
 * The gym, with today's sets held here first.
 *
 * A set shows the moment it is typed and the whole of today goes to the server
 * behind it, so nothing waits on the network between two sets. If the save
 * fails the sets stay on the page and it says that they are only here.
 */
export function useGym() {
  const feed = useFeed<Gym>("/api/health/gym", { everyMs: 10 * 60_000, scopes: ["health"] });
  const [mine, setMine] = useState<{ day: string; log: SetLog[] } | null>(null);
  const [state, setState] = useState<"" | "saving" | "failed">("");
  const today = feed.data?.today ?? "";
  const kept = useMemo(() => feed.data?.sessions.find((s) => s.day === today && s.log), [feed.data, today]);
  const log = useMemo(() => (mine && mine.day === today ? mine.log : kept?.log ?? []), [mine, kept, today]);

  const sending = useRef<Promise<unknown>>(Promise.resolve()), latest = useRef<SetLog[]>([]);
  const save = useCallback((next: SetLog[]) => {
    latest.current = next;
    setMine({ day: today, log: next }); setState("saving");
    // One at a time, in order, and only ever the newest list.
    sending.current = sending.current.then(async () => {
      if (latest.current !== next) return;
      const r = await fetch("/api/health/gym", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ log: next }) }).then((x) => x.json()).catch(() => null);
      if (latest.current !== next) return;
      setState(r?.ok ? "" : "failed");
      if (r?.ok) notifyDataChanged("health");
    });
  }, [today]);

  const before = useMemo(() => (feed.data?.sessions ?? []).filter((s) => s !== kept), [feed.data, kept]);
  const sessions = useMemo<Session[]>(() => {
    if (!log.length) return before;
    const s = sessionOf(log);
    return [{ id: kept?.id ?? "today", day: today, title: s.title, minutes: s.minutes, source: "manual", exercises: s.exercises, log }, ...before];
  }, [before, log, kept, today]);
  const known = useMemo(() => lifts(before), [before]);
  const best = useCallback((s: { lift: string; kg: number; reps: number }) => isBest(s, known, log), [known, log]);

  return { ready: !!feed.data, failed: feed.failed && !feed.data, today, log, save, retry: () => save(log), state, sessions, known, best };
}
export type GymState = ReturnType<typeof useGym>;
