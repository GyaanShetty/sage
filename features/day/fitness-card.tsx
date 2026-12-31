"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { Bar } from "@/components/kit";
import { sayWorked, worked } from "@/core/health/lift";
import { Body } from "@/features/health/body";
import { SetLine } from "@/features/health/set-line";
import type { GymState } from "@/features/health/use-gym";
import type { Now } from "@/core/health/now";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

interface Health {
  today: { steps: number | null; sleepHours: number | null; waterMl: number | null; activeKcal: number | null } | null;
  goals: { steps: number; sleepHours: number; waterMl: number; activeKcal: number; workoutsPerWeek: number };
  workoutsThisWeek: number;
}
const SPANS = [["Today", 0], ["7 days", 6], ["30 days", 29]] as const;
const back = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export function FitnessCard({ gym }: { gym: GymState }) {
  const h = useFeed<Health>("/api/health?days=30", { everyMs: 10 * 60_000, scopes: ["health"] }).data;
  const burn = useFeed<Now>("/api/health/now", { everyMs: 10 * 60_000, scopes: ["health"] }).data?.burn;
  const [span, setSpan] = useState<number | null>(null), [err, setErr] = useState("");
  // Opens on today once there is something in it, and on the week until then.
  const at = span ?? (gym.log.length ? 0 : 1);
  const lit = useMemo(() => (gym.today ? worked(gym.sessions.filter((s) => s.day >= back(gym.today, SPANS[at][1]))) : {}), [gym.sessions, gym.today, at]);
  const say = sayWorked(lit);

  const drink = async () => {
    const r = await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ waterMl: 250 }) }).then((x) => x.json()).catch(() => null);
    setErr(r?.ok ? "" : "That did not save. Try it again.");
    if (r?.ok) { sound.tick(); notifyDataChanged("health"); }
  };
  const t = h?.today, g = h?.goals, n = (v: number) => v.toLocaleString("en-IN");
  const rows = g ? [
    { k: "Steps", v: t?.steps ?? null, of: g.steps, say: n },
    { k: "Sleep", v: t?.sleepHours ?? null, of: g.sleepHours, say: (v: number) => `${Math.round(v * 10) / 10} h` },
    { k: "Water", v: t?.waterMl ?? null, of: g.waterMl, say: (v: number) => `${Math.round(v / 10) / 100} l` },
    { k: "Active", v: burn?.active || (t?.activeKcal ?? null), of: g.activeKcal, say: (v: number) => `${n(Math.round(v))} kcal` },
  ] : [];

  return (
    <section className="k-card hd-fit" aria-label="Fitness">
      <header className="k-h">
        <h2>Fitness</h2>
        <div className="pick" role="group" aria-label="Worked over">{SPANS.map(([name], i) => <button key={name} aria-pressed={at === i} onClick={() => setSpan(i)}>{name}</button>)}</div>
        <Link href="/fitness" aria-label="Open Fitness"><ArrowUpRight aria-hidden /></Link>
      </header>
      <div className="hd-fit-b">
        <div className="hd-fig">
          <Body worked={lit} say={say} />
          <p className="k-note">{say || (gym.failed ? "The gym log did not load." : !gym.ready ? "Reading the gym log" : at ? `Nothing trained in ${SPANS[at][0]}.` : "Nothing trained yet today.")}</p>
        </div>
        <div className="hd-fit-r">
          <dl>
            {rows.map((r) => <div key={r.k}><dt>{r.k}</dt><dd>{r.v === null ? "none in" : r.say(r.v)}<small> of {r.say(r.of)}</small></dd><Bar of={r.v === null ? null : r.v / r.of} /></div>)}
          </dl>
          <div className="hd-fit-a">
            <button className="act" onClick={() => void drink()}><Plus aria-hidden /> 250 ml water</button>
            {h && <span className="k-note">{h.workoutsThisWeek} of {h.goals.workoutsPerWeek} workouts this week</span>}
            {!!burn?.total && <Link href="/fitness" className="k-note">{n(burn.total)} kcal burned in all today</Link>}
          </div>
          {err && <p className="k-err" role="alert">{err}</p>}
          <SetLine gym={gym} />
        </div>
      </div>
    </section>
  );
}
