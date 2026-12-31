"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { isBest, lifts, sessionOf, type Session, type SetKind, type SetLog } from "@/core/health/lift";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";

interface Gym { today: string; sessions: Session[] }
export interface More { name?: string; note?: string; start?: string }
const put = (body: object) => fetch("/api/health/gym", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => null) as Promise<{ ok?: boolean; error?: string } | null>;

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

  const sending = useRef<Promise<unknown>>(Promise.resolve()), latest = useRef<SetLog[]>([]), more = useRef<More>({}), [said, setSaid] = useState<More>({});
  const save = useCallback((next: SetLog[], also?: More) => {
    latest.current = next; if (also) { more.current = { ...more.current, ...also }; setSaid((s) => ({ ...s, ...also })); }
    setMine({ day: today, log: next }); setState("saving");
    // One at a time, in order, and only ever the newest list.
    sending.current = sending.current.then(async () => {
      if (latest.current !== next) return;
      const sent = more.current, r = await put({ log: next, day: today, ...sent });
      if (r?.ok && more.current === sent) more.current = {};
      if (latest.current !== next) return;
      setState(r?.ok ? "" : "failed");
      if (r?.ok) notifyDataChanged("health");
    });
  }, [today]);

  /** Another day's sets, put right after the fact. Says what went wrong, or nothing. */
  const saveDay = useCallback(async (day: string, next: SetLog[], also: More = {}): Promise<string> => {
    if (day === today) { save(next, also); return ""; }
    const r = await put({ day, log: next, ...also }); if (r?.ok) notifyDataChanged("health");
    return r?.ok ? "" : r?.error ?? "That did not save. Try it again.";
  }, [today, save]);

  const before = useMemo(() => (feed.data?.sessions ?? []).filter((s) => s !== kept), [feed.data, kept]);
  const sessions = useMemo<Session[]>(() => {
    if (!log.length) return before;
    const also = { name: said.name ?? kept?.name, start: said.start ?? kept?.start }, note = said.note ?? kept?.note, s = sessionOf(log, also);
    return [{ id: kept?.id ?? "today", day: today, title: s.title, minutes: s.minutes, source: "manual", exercises: s.exercises, log, ...(also.name ? { name: also.name } : {}), ...(note ? { note } : {}) }, ...before];
  }, [before, log, kept, today, said]);
  const known = useMemo(() => lifts(before), [before]);
  const best = useCallback((s: { lift: string; kg: number; reps: number; kind?: SetKind }) => isBest(s, known, log), [known, log]);

  return { ready: !!feed.data, failed: feed.failed && !feed.data, today, log, save, saveDay, retry: () => save(log), state, sessions, known, best };
}
export type GymState = ReturnType<typeof useGym>;
