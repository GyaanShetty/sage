"use client";

import { useEffect, useMemo, useState } from "react";
import { MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import type { Kit } from "@/core/fitness/moves";
import { GUIDE, muscleFrom } from "@/core/fitness/muscles";
import { sayWeek, week } from "@/core/fitness/plan";
import { useGym } from "@/features/health/use-gym";
import { sound } from "@/lib/sound";
import { Eating } from "./food";
import { Figure } from "./figure";
import { Good } from "./good";
import { HowTo, MuscleCard } from "./muscle";
import { Stretching } from "./stretch";
import { Train } from "./train";
import { useFit } from "./use-fit";
import "@/components/kit.css";
import "@/components/page.css";
import "@/features/health/gym.css";
import "./fitness.css";

const TABS = [["body", "Body"], ["train", "Train"], ["stretch", "Stretch"], ["food", "Food"], ["good", "What works"]] as const;
type Tab = (typeof TABS)[number][0];
const asTab = (v: string | null): Tab => TABS.find(([k]) => k === v)?.[0] ?? "body";

export function FitnessView() {
  const gym = useGym(), fit = useFit(), [tab, setTab] = useState<Tab>("body"), [m, setM] = useState<Muscle>("chest"), [kit, setKit] = useState<Kit | null>(null);
  // The address says which part is open, so a link, Back and a reload all come to the same place.
  useEffect(() => {
    const read = () => { const q = new URLSearchParams(location.search), of = q.get("muscle"); setTab(of ? "body" : asTab(q.get("see"))); const hit = of ? (of in GUIDE ? (of as Muscle) : muscleFrom(of)) : null; if (hit) setM(hit); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
  }, []);
  const see = (t: Tab) => { sound.tick(); setTab(t); history.pushState(null, "", t === "body" ? "/fitness" : `/fitness?see=${t}`); };
  const pick = (x: Muscle) => { sound.tick(); setM(x); history.replaceState(null, "", `/fitness?muscle=${x}`); };
  const now = useMemo(() => (gym.today ? week(gym.sessions, gym.today) : []), [gym.sessions, gym.today]);
  const shade = useMemo(() => Object.fromEntries(now.map((x) => [x.muscle, x.sets / x.want[0]])) as Partial<Record<Muscle, number>>, [now]);
  const sets = (x: Muscle) => { const w = now.find((y) => y.muscle === x), n = w ? Math.round(w.sets * 10) / 10 : 0; return `${n} of ${GUIDE[x].week[0]} sets`; };
  const log = (name: string) => { gym.save([...gym.log, { lift: name, kg: gym.known.find((k) => k.name === name)?.last.kg ?? 0, reps: gym.known.find((k) => k.name === name)?.last.reps ?? 10, at: new Date().toISOString() }]); see("train"); };
  return (
    <div className="k-page ft">
      <header className="ft-top"><div><h1>Fitness</h1><p>{gym.ready ? sayWeek(gym.sessions, gym.today) : gym.failed ? "Your training did not load. The guides below still work." : "Loading your week"}</p></div>
        <nav aria-label="Parts of this page">{TABS.map(([k, n]) => <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => see(k)}>{n}</button>)}</nav></header>
      {tab === "body" && <><div className="ft-anat"><Figure shade={shade} on={m} pick={pick} say={sets} /><MuscleCard m={m} done={now.find((x) => x.muscle === m)?.sets ?? 0} sessions={gym.sessions} today={gym.today} /></div><p className="sr-only" aria-live="polite">{MUSCLE_NAMES[m]}</p><HowTo key={m} m={m} kit={kit ?? fit.profile.setup.kit} setKit={setKit} log={log} /></>}
      {tab === "train" && <Train gym={gym} fit={fit} />}
      {tab === "stretch" && <Stretching />}
      {tab === "food" && <Eating fit={fit} />}
      {tab === "good" && <Good />}
    </div>
  );
}
