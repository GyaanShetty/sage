"use client";

import { Lines } from "@/components/skeleton";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Sparkles } from "lucide-react";
import { Big, Scenery, Shot } from "@/components/kit";
import { PLATES, plateAt, plateSrc } from "@/components/plates";
import type { Overview } from "@/core/crowler";
import { greeting } from "@/core/home/say";
import type { DayPlan } from "@/core/day/plan-read";
import type { Life, Slot } from "@/core/life";
import { PlanCard } from "@/features/ask/plan-card";
import { LifeView } from "@/features/life/life-view";
import { agoSaid } from "@/lib/ago";
import { TZ, tzHour } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { FitnessCard } from "./fitness-card";
import { useGym } from "@/features/health/use-gym";
import { useHabits } from "@/features/habits/use-habits";
import { Planner } from "./planner";
import { Yours } from "./yours";
import "@/components/page.css";
import "./home.css";

const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });

/** The minute, after the page has hydrated: the server's clock is not this one. */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(t); }, []);
  return now;
}

/** What today holds, with a line across it at now. */
function Today({ life, failed, now }: { life: Life | null; failed: boolean; now: Date | null }) {
  const [tick, setTick] = useState<Record<string, boolean>>({}), [err, setErr] = useState(""), [plan, setPlan] = useState<DayPlan | "busy" | null>(null);
  const slots = life?.slots ?? [];
  const done = (s: Slot) => (s.task ? tick[s.task] ?? !!s.done : s.past);
  const timed = slots.filter((s) => s.at !== "any time"), loose = slots.filter((s) => s.at === "any time");
  const hm = now ? clock.format(now) : "", at = timed.findIndex((s) => s.at > hm), line = at < 0 ? timed.length : at;

  const flip = async (s: Slot) => {
    const to = !done(s);
    setTick((t) => ({ ...t, [s.task!]: to })); setErr(""); if (to) sound.tick();
    const r = await fetch(`/api/task/${s.task}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: to ? "done" : "todo" }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) notifyDataChanged("tasks");
    else { setTick((t) => ({ ...t, [s.task!]: !to })); setErr(`"${s.text}" was not saved. Try again.`); }
  };
  const fit = async () => {
    setPlan("busy"); setErr("");
    const r = await fetch("/api/day/plan", { method: "POST" }).then((x) => x.json()).catch(() => null);
    if (r?.ok) setPlan(r.data); else { setPlan(null); setErr("The day could not be planned. Try again."); }
  };
  const row = (s: Slot, key: string) => (
    <li key={key} className={done(s) ? "done" : ""}>
      <time>{s.at === "any time" ? "" : s.at}</time>
      {s.task ? <button onClick={() => void flip(s)} aria-pressed={done(s)} aria-label={`${s.text}, ${done(s) ? "done" : "not done"}`}><i><Check aria-hidden /></i><span>{s.text}</span></button> : <span className="ev">{s.text}</span>}
    </li>
  );
  return (
    <section className="k-pane hd-today" aria-label="Today">
      <header><h2>Today</h2>{slots.length > 0 && <span className="k-note">{slots.filter(done).length} of {slots.length} done</span>}{!plan && <button className="hd-loose" onClick={() => void fit()}><Sparkles aria-hidden /> Plan my day</button>}</header>
      {plan === "busy" ? <p className="k-note" role="status"><i className="spin-b" /> Finding room for what is loose</p> : plan ? <PlanCard plan={plan} onDone={() => setPlan(null)} />
        : !life ? <p className="k-note">{failed ? "The day could not be read. It is asked again by itself." : "Reading your day"}</p>
        : !slots.length ? <p className="k-note">Nothing in it yet. Type the day in the box and it lands here.</p>
        : (
          <ol>
            {timed.slice(0, line).map((s, i) => row(s, `a${i}${s.text}`))}
            {now && <li className="now"><time>{hm}</time><u /></li>}
            {timed.slice(line).map((s, i) => row(s, `b${i}${s.text}`))}
            {loose.map((s, i) => row(s, `c${i}${s.text}`))}
          </ol>
        )}
      {err && <p className="k-err" role="alert">{err}</p>}
    </section>
  );
}

interface Story { title: string; link: string; source: string; published: string | null; image: string }
function Papers() {
  const f = useFeed<{ shots: Story[] }>("/api/pictures", { everyMs: 15 * 60_000 });
  const [lead, ...rest] = f.data?.shots ?? [];
  return (
    <section className="k-card hd-news" aria-label="News">
      <header className="k-h"><h2>News</h2><Link href="/news" aria-label="Open News"><ArrowUpRight aria-hidden /></Link></header>
      {lead ? (
        <>
          <a className="lead" href={lead.link} target="_blank" rel="noreferrer"><Shot src={lead.image} from={lead.source} /><b>{lead.title}</b><small>{lead.source}{lead.published ? `, ${agoSaid(lead.published)}` : ""}</small></a>
          {rest.slice(0, 2).map((s) => <a key={s.link} href={s.link} target="_blank" rel="noreferrer"><Shot src={s.image} from={s.source} /><span>{s.title}</span></a>)}
        </>
      ) : <p className="k-note">{f.loading ? <Lines n={4} label="Fetching the papers" /> : "No stories came back. The papers are asked again every quarter of an hour."}</p>}
    </section>
  );
}

function Market() {
  const f = useFeed<Overview>("/api/crowler?limit=12", { everyMs: 15 * 60_000 }), o = f.data, b = o?.breadth;
  const p = PLATES.mumbai;
  const mover = (m?: { symbol: string; changePct: number }) => m && <li key={m.symbol}><Link href={`/crowler?s=${m.symbol}`}><span>{m.symbol}</span><b className={m.changePct < 0 ? "dn" : "up"}>{m.changePct > 0 ? "+" : "−"}{Math.abs(m.changePct).toFixed(1)}%</b></Link></li>;
  return (
    <section className="k-card hd-mkt" aria-label="Stocks">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src={plateSrc("mumbai")} alt="" loading="lazy" style={{ objectPosition: p.at }} />
      <header className="k-h"><h2>Stocks</h2><Link href="/crowler" aria-label="Open Stocks"><ArrowUpRight aria-hidden /></Link></header>
      {b ? (
        <>
          <div><Big v={((b.up / Math.max(1, b.total)) * 100).toFixed(1)} unit="%" /><p className="k-note">of {b.total.toLocaleString("en-IN")} NSE companies rose</p></div>
          <span className="hd-tilt" aria-hidden><i className="up" style={{ flexGrow: b.up }} /><i style={{ flexGrow: b.flat }} /><i className="dn" style={{ flexGrow: b.down }} /></span>
          <ul>{(o!.mine.length ? o!.mine.slice(0, 4) : [o!.gainers[0], o!.gainers[1], o!.losers[0], o!.losers[1]]).map(mover)}</ul>
        </>
      ) : <p className="k-note">{f.loading ? "Reading the last close" : o?.status === "empty" ? "No prices collected yet." : "The crawler isn't answering. It is asked again by itself."}</p>}
    </section>
  );
}

export function HomeView() {
  const feed = useFeed<Life>("/api/life", { everyMs: 2 * 60_000 }), life = feed.data, now = useNow();
  // Held here because the box and the cards change the same rows. Two copies
  // would each save over what the other had just added.
  const gym = useGym(), habits = useHabits();
  const hour = now ? tzHour(now) : null;
  const late = life?.late ?? 0;
  const ahead = life?.slots.find((s) => !s.past && !s.done && s.at !== "any time");
  return (
    <div className="k-page hd">
      <Scenery plate={plateAt(hour ?? 12)} tall className="hd-top">
        <div className="hd-l">
          <div>
            <h1 className="k-h1">{hour === null ? "Hello" : greeting(hour)}</h1>
            <p className="k-sub">{now ? `${day.format(now)}. ` : ""}{!life ? "" : [late ? `${late} ${late === 1 ? "task is" : "tasks are"} late.` : "", ahead ? `${ahead.text} at ${ahead.at}.` : late ? "" : "Nothing else has a time today."].filter(Boolean).join(" ")}</p>
          </div>
          <Planner gym={gym} habits={habits.list} />
        </div>
        <Today life={life} failed={feed.failed} now={now} />
      </Scenery>
      <div className="hd-row"><FitnessCard gym={gym} /><Papers /><Market /></div>
      <Yours habits={habits} />
      <LifeView />
    </div>
  );
}
