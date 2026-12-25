"use client";

import { useCallback, useState } from "react";
import { addDays, assess, type HabitState } from "@/core/habits";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { tzDay } from "@/lib/config";

/** The list, with ticks that land the moment they are tapped. */
export function useHabits() {
  const feed = useFeed<HabitState[]>("/api/habits", { everyMs: 5 * 60_000, scopes: ["habits"] });
  const [mine, setMine] = useState<HabitState[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = mine ?? feed.data;

  const send = useCallback(async (body: object, before: HabitState[] | null) => {
    const r = await fetch("/api/habits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then((x) => x.json()).catch(() => null);
    if (r?.ok) { setMine(r.data as HabitState[]); setError(null); notifyDataChanged("habits"); return true; }
    // Take it back rather than show a tick that was never saved.
    setMine(before); setError("Not saved. Try again.");
    return false;
  }, []);

  const tick = (h: HabitState, day = tzDay()) => {
    if (!list) return;
    const on = !h.days.includes(day);
    const days = on ? [...h.days, day] : h.days.filter((d) => d !== day);
    setMine(list.map((x) => (x.id === h.id ? assess(x, days.map((d) => ({ habitId: h.id, day: d })), tzDay()) : x)));
    sound.tick();
    void send({ action: "tick", id: h.id, on, day, name: h.name }, list);
  };

  return {
    list, error, loading: feed.loading && !list, failed: feed.failed && !list, tick,
    add: (name: string, perWeek: number) => send({ action: "add", name, perWeek }, list),
    archive: (id: string) => send({ action: "archive", id }, list),
  };
}

export const lastDays = (n: number, today = tzDay()) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
