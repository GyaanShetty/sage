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
import { FormCheck } from "./form";
import { Good } from "./good";
import { Joints } from "./joints";
import { Gym, type Part } from "./gym";
import { HowTo, MuscleCard } from "./muscle";
import { Stretching } from "./stretch";
import { Today } from "./today";
import { useFit } from "./use-fit";
import { useLive, useRoutines } from "./use-routines";
import { begin, itemOf } from "@/core/fitness/routines";
import { pastOf } from "@/core/health/lift";
import "@/components/kit.css";
import "@/components/page.css";
import "@/features/health/gym.css";
import "./fitness.css";

const TABS = [["today", "Today"], ["gym", "Gym"], ["form", "Form"], ["body", "Body"], ["joints", "Joints"], ["food", "Food"], ["stretch", "Stretch"], ["good", "What works"]] as const;
type Tab = (typeof TABS)[number][0];
const asTab = (v: string | null): Tab => (v === "train" ? "gym" : TABS.find(([k]) => k === v)?.[0] ?? "today");

export function FitnessView() {
  const gym = useGym(), fit = useFit(), mine = useRoutines(), live = useLive(gym), [part, setPart] = useState<Part>("mine"), [tab, setTab] = useState<Tab>("today"), [m, setM] = useState<Muscle>("chest"), [kit, setKit] = useState<Kit | null>(null);
  // The address says which part is open, so a link, Back and a reload all come to the same place.
  useEffect(() => {
    const read = () => { const q = new URLSearchParams(location.search), of = q.get("muscle"); setTab(of ? "body" : q.get("joint") ? "joints" : asTab(q.get("see"))); const hit = of ? (of in GUIDE ? (of as Muscle) : muscleFrom(of)) : null; if (hit) setM(hit); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
  }, []);
  const see = (t: Tab) => { sound.tick(); setTab(t); history.pushState(null, "", t === "today" ? "/fitness" : `/fitness?see=${t}`); };
  const check = (lift: string) => { sound.tick(); history.pushState(null, "", `/fitness?see=form&lift=${encodeURIComponent(lift)}`); setTab("form"); };
  const pick = (x: Muscle) => { sound.tick(); setM(x); history.replaceState(null, "", `/fitness?muscle=${x}`); };
  const now = useMemo(() => (gym.today ? week(gym.sessions, gym.today) : []), [gym.sessions, gym.today]);
  const shade = useMemo(() => Object.fromEntries(now.map((x) => [x.muscle, x.sets / x.want[0]])) as Partial<Record<Muscle, number>>, [now]);
  const sets = (x: Muscle) => { const w = now.find((y) => y.muscle === x), n = w ? Math.round(w.sets * 10) / 10 : 0; return `${n} of ${GUIDE[x].week[0]} sets`; };
  /** Puts a lift into the workout under way, or starts one with it. */
  const log = (name: string) => { if (live.live) { if (!live.live.items.some((i) => i.lift === name)) live.change({ ...live.live, items: [...live.live.items, itemOf(name)] }); } else if (gym.today) live.start(begin({ name: "Workout", items: [itemOf(name)] }, gym.today, (l) => pastOf(gym.sessions, l)[0] ?? null)); see("gym"); };
  return (
    <div className="k-page ft">
      <header className="ft-top"><div><h1>Fitness</h1><p>{gym.ready ? sayWeek(gym.sessions, gym.today) : gym.failed ? "Your training did not load. The guides below still work." : "Loading your week"}</p></div>
        <nav aria-label="Parts of this page">{TABS.map(([k, n]) => <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => see(k)}>{n}{k === "gym" && live.live && <i>under way</i>}</button>)}</nav></header>
      {tab === "body" && <><div className="ft-anat"><Figure shade={shade} on={m} pick={pick} say={sets} /><MuscleCard m={m} done={now.find((x) => x.muscle === m)?.sets ?? 0} sessions={gym.sessions} today={gym.today} /></div><p className="sr-only" aria-live="polite">{MUSCLE_NAMES[m]}</p><HowTo key={m} m={m} kit={kit ?? fit.profile.setup.kit} setKit={setKit} log={log} /></>}
      {tab === "today" && <Today gym={gym} fit={fit} mine={mine} live={live} see={see} />}
      {tab === "gym" && <Gym gym={gym} fit={fit} mine={mine} state={live} part={part} setPart={setPart} check={check} />}
      {tab === "form" && <FormCheck gym={gym} live={live} />}
      {tab === "joints" && <Joints gym={gym} log={log} />}
      {tab === "stretch" && <Stretching />}
      {tab === "food" && <Eating fit={fit} />}
      {tab === "good" && <Good />}
    </div>
  );
}
