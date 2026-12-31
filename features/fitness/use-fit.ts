"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { targetOf, total, type Ate, type Facts, type Read } from "@/core/fitness/food";
import { FRESH, type Fit, type Profile } from "@/core/fitness/profile";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";

const send = (method: string, body: object) => fetch("/api/fitness", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; error?: string; data?: Record<string, unknown> } | null>;
export type Part = Partial<{ facts: Partial<Facts>; setup: Partial<Profile["setup"]>; eats: Profile["eats"] }>;

/** What you are, what you ate and what you should. Changes show at once and are put back if they don't save. */
export function useFit() {
  const feed = useFeed<Fit>("/api/fitness", { everyMs: 10 * 60_000, scopes: ["health"] });
  const [mine, setMine] = useState<Profile | null>(null), [food, setFood] = useState<{ day: string; items: Ate[] } | null>(null), [wrong, setWrong] = useState("");
  const d = feed.data, today = d?.today ?? "", profile = mine ?? d?.profile ?? FRESH;
  const items = useMemo(() => (food && food.day === today ? food.items : d?.food.find((x) => x.day === today)?.items ?? []), [food, d, today]);
  const kg = d?.weight?.kg ?? profile.facts.weightKg;
  const target = useMemo(() => (d ? targetOf({ ...profile.facts, weightKg: kg }, d.year) : null), [d, profile, kg]);

  const change = useCallback(async (p: Part) => {
    const was = profile;
    setMine({ facts: { ...was.facts, ...p.facts }, setup: { ...was.setup, ...p.setup }, eats: p.eats ?? was.eats, set: { facts: was.set.facts || !!p.facts, setup: was.set.setup || !!p.setup } }); setWrong("");
    const r = await send("PUT", p);
    if (r?.ok) setMine(r.data?.profile as Profile); else { setMine(was); setWrong("That did not save. Try it again."); }
    return !!r?.ok;
  }, [profile]);

  const line = useRef<Promise<unknown>>(Promise.resolve()), latest = useRef<Ate[]>([]);
  const keep = useCallback((next: Ate[]) => {
    latest.current = next; setFood({ day: today, items: next }); setWrong("");
    line.current = line.current.then(async () => {
      if (latest.current !== next) return;
      const r = await send("PUT", { food: next });
      if (latest.current !== next) return;
      if (r?.ok) notifyDataChanged("health"); else setWrong("Not saved. What you ate is only on this page.");
    });
  }, [today]);
  const add = useCallback((got: Read[]) => { const at = new Date().toISOString(); keep([...items, ...got.map((g): Ate => ({ ...g, id: crypto.randomUUID(), at }))]); }, [items, keep]);
  const weigh = useCallback(async (text: string, image?: string): Promise<Read[] | string> => { const r = await send("POST", { weigh: text, ...(image ? { image } : {}) }); return r?.ok ? (r.data?.got as Read[]) : r?.error ?? "Couldn't reach it. Try again."; }, []);

  return { ready: !!d, failed: feed.failed && !d, today, year: d?.year ?? 2026, profile, kg, weighed: d?.weight ?? null, target, items, sum: useMemo(() => total(items), [items]), days: d?.food ?? [], change, keep, add, weigh, wrong, retry: () => keep(items) };
}
export type FitState = ReturnType<typeof useFit>;
