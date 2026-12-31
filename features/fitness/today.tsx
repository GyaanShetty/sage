"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Droplet, PictureInPicture2, Play, Settings2, X } from "lucide-react";
import type { Now } from "@/core/health/now";
import { litres } from "@/core/health/water";
import { weekday } from "@/core/fitness/routines";
import { nextDay, planOf, sayWeek } from "@/core/fitness/plan";
import { Bar, Big, Trend } from "@/components/kit";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import type { GymState } from "@/features/health/use-gym";
import type { FitState } from "./use-fit";
import type { LiveState, RoutineState } from "./use-routines";
import { Links } from "./links";
import "./gym.css";

const n = (v: number) => Math.round(v).toLocaleString("en-IN"), DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), TICK = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" }), AT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const send = (url: string, method: string, body?: object) => fetch(url, { method, headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; error?: string } | null>;

/** Today's figures, and a way to add a drink. */
export function useNow() {
  const feed = useFeed<Now>("/api/health/now", { everyMs: 5 * 60_000, scopes: ["health"] }), [wrong, setWrong] = useState(""), [busy, setBusy] = useState(false);
  const act = async (r: ReturnType<typeof send>) => { setBusy(true); const x = await r; setBusy(false); setWrong(x?.ok ? "" : x?.error ?? "That did not save. Try it again."); if (x?.ok) { sound.tick(); notifyDataChanged("health"); } return !!x?.ok; };
  return { now: feed.data, failed: feed.failed && !feed.data, wrong, busy, drink: (ml: number) => act(send("/api/health/water", "POST", { ml })), undo: (id: string) => act(send(`/api/health?report=${encodeURIComponent(id)}`, "DELETE")), change: (b: object) => act(send("/api/health/water", "PUT", b)) };
}
type NowState = ReturnType<typeof useNow>;

const FLOAT = `:root{color-scheme:dark}*{box-sizing:border-box;margin:0}body{background:#141414;color:#f2f2f2;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;padding:14px 16px;overflow:hidden}dl{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}dt,small,p{color:#a3a3a3;font-size:12px}small{display:block;font-weight:400;letter-spacing:0;line-height:1.4}dd{font-size:24px;font-weight:300;letter-spacing:-.03em;line-height:1.2;font-variant-numeric:tabular-nums}div.b{display:flex;gap:6px;margin-top:12px;align-items:center}button{min-height:32px;padding:0 12px;border:0;border-radius:99px;background:#2a2a2a;color:#f2f2f2;font:inherit;cursor:pointer}button:hover{background:#3a3a3a}:focus-visible{outline:2px solid #f2f2f2;outline-offset:2px}`;
type Pip = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };
/** A small window that stays on top of everything else on the desktop. Chrome and Edge have it. */
export function Float({ s }: { s: NowState }) {
  const [win, setWin] = useState<Window | null>(null), [no, setNo] = useState(""), d = s.now;
  const open = async () => {
    if (win) { win.close(); return; }
    const pip = (window as unknown as { documentPictureInPicture?: Pip }).documentPictureInPicture;
    if (!pip) { setNo("This browser can't float a window. Chrome and Edge on a laptop can."); return; }
    try { const w = await pip.requestWindow({ width: 340, height: 158 }); w.document.title = "SAGE"; w.document.documentElement.lang = "en"; const css = w.document.createElement("style"); css.textContent = FLOAT; w.document.head.append(css); w.addEventListener("pagehide", () => setWin(null), { once: true }); setWin(w); setNo(""); } catch { setNo("The window did not open. Try it again."); }
  };
  return <><button type="button" className="act" aria-pressed={!!win} onClick={() => void open()}><PictureInPicture2 aria-hidden /> {win ? "Close the floating window" : "Float on my desktop"}</button>{no && <p className="k-note" role="status">{no}</p>}
    {win && d && createPortal(<main><dl><div><dt>Steps</dt><dd>{d.steps === null ? "–" : n(d.steps)}<small>of {n(d.goals.steps)}</small></dd></div><div><dt>{d.burn.total === null ? "Active" : "Burned"}</dt><dd>{n(d.burn.total ?? d.burn.active)}<small>ate {n(d.eaten.kcal)}</small></dd></div><div><dt>Water</dt><dd>{litres(d.water.ml)}<small>of {litres(d.water.goal)}</small></dd></div></dl><div className="b">{d.water.set.cups.slice(0, 3).map((ml) => <button key={ml} type="button" disabled={s.busy} onClick={() => void s.drink(ml)} aria-label={`Add ${ml} ml of water`}>+{ml}</button>)}<p>{s.wrong}</p></div></main>, win.document.body)}</>;
}

function Water({ s, d }: { s: NowState; d: Now }) {
  const w = d.water, [own, setOwn] = useState(""), [open, setOpen] = useState(false), [goal, setGoal] = useState(""), left = Math.max(0, w.goal - w.ml), ml = Math.round(Number(own));
  const add = (e: FormEvent) => { e.preventDefault(); if (ml >= 30 && ml <= 3000) void s.drink(ml).then((ok) => ok && setOwn("")); };
  return (
    <section className="td-water">
      <header className="k-h"><h2>Water</h2><button type="button" className="act icon" aria-expanded={open} aria-label="Water settings" onClick={() => setOpen(!open)}><Settings2 aria-hidden /></button></header>
      <div className="td-tank"><div className="td-fill" role="img" aria-label={`${litres(w.ml)} of ${litres(w.goal)}`}><i style={{ height: `${Math.min(100, (w.ml / w.goal) * 100)}%` }} />{w.pace > 0 && w.pace < w.goal && <u style={{ bottom: `${(w.pace / w.goal) * 100}%` }} />}</div>
        <div><Big v={(w.ml / 1000).toFixed(2).replace(/\.?0+$/, "")} unit={`of ${litres(w.goal)}`} /><p>{!left ? "That's the day's water in." : w.ml >= w.pace ? `On track. ${litres(left)} to go.` : `${litres(w.pace - w.ml)} behind an even day. The line marks where that would be.`}</p>
          <div className="td-cups">{w.set.cups.map((c) => <button key={c} type="button" className="act" disabled={s.busy} onClick={() => void s.drink(c)}><Droplet aria-hidden /> {c} ml</button>)}</div>
          <form onSubmit={add}><input className="fld" inputMode="numeric" value={own} onChange={(e) => setOwn(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Another amount" aria-label="Another amount, in ml" /><button className="act" disabled={s.busy || !(ml >= 30 && ml <= 3000)}>Add ml</button></form></div></div>
      {open && <div className="td-set">
        <form onSubmit={(e) => { e.preventDefault(); const g = Math.round(Number(goal) * 1000); if (g >= 500 && g <= 6000) void s.change({ goal: g }).then((ok) => ok && setGoal("")); }}><label>Litres a day<input className="fld" inputMode="decimal" value={goal} placeholder={String(w.goal / 1000)} onChange={(e) => setGoal(e.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 4))} /></label><button className="act" disabled={s.busy || !(Number(goal) >= 0.5 && Number(goal) <= 6)}>Set</button>{w.suggest && w.suggest !== w.goal && <button type="button" className="act" disabled={s.busy} onClick={() => void s.change({ goal: w.suggest })}>Use {litres(w.suggest)}, from your weight</button>}</form>
        <label className="td-on"><input type="checkbox" checked={w.set.remind} disabled={s.busy} onChange={(e) => void s.change({ remind: e.target.checked })} /> Remind me when I fall behind, at most every two hours</label>
        <p className="k-note">Reminders come as notifications, so turn those on in Settings. They also need SAGE&apos;s minute clock running.</p></div>}
      {(w.drinks.length > 0 || w.fromPhone > 0) && <ul className="td-drinks">{[...w.drinks].reverse().map((x) => <li key={x.id}><span>{x.ml} ml</span><small>{AT.format(new Date(x.at))}</small><button type="button" disabled={s.busy} onClick={() => void s.undo(x.id)} aria-label={`Take back ${x.ml} ml at ${AT.format(new Date(x.at))}`}><X aria-hidden /></button></li>)}{w.fromPhone > 0 && <li><span>{n(w.fromPhone)} ml</span><small>from your phone</small></li>}</ul>}
      <Trend bars dots={d.days.map((x) => ({ at: DAY.format(new Date(x.day)), tick: TICK.format(new Date(x.day)), v: x.waterMl }))} target={{ v: w.goal, text: litres(w.goal) }} label="Water by day" say={litres} height={150} />
      {s.wrong && <p className="k-err" role="alert">{s.wrong}</p>}
    </section>
  );
}

export function Today({ gym, fit, mine, live, see }: { gym: GymState; fit: FitState; mine: RoutineState; live: LiveState; see: (t: "gym" | "food") => void }) {
  const s = useNow(), d = s.now;
  if (!d) return <section><p className="k-note">{s.failed ? "Today did not load. It is asked for again by itself." : "Adding up today"}</p></section>;
  const b = d.burn, days = planOf(fit.profile.setup), planned = mine.list.find((r) => r.id === mine.week[weekday(d.today)]), did = gym.sessions.find((x) => x.day === d.today && x.exercises.length), off = !planned && mine.week.some(Boolean), next = gym.today ? days[nextDay(days, gym.sessions, gym.today)].name : "";
  const parts: [string, number, string][] = [["At rest", b.rest ?? 0, "just being alive, so far today"], ...(b.from === "phone" ? [["Moving", b.active, "from your phone"] as [string, number, string]] : [["Walking", b.walk, "from your steps"] as [string, number, string], ["Training", b.train, "from your workouts"] as [string, number, string]])], most = Math.max(1, ...parts.map((p) => p[1]));
  return (
    <div className="td">
      <div className="td-top">
        <section><header className="k-h"><h2>Steps</h2></header><Big v={d.steps === null ? null : n(d.steps)} unit={`of ${n(d.goals.steps)}`} /><Bar of={d.steps === null ? null : d.steps / d.goals.steps} /><p>{d.steps === null ? "Nothing from your phone yet today. Connect it below." : `${d.km ? `${d.km.toFixed(1)} km. ` : ""}${d.steps >= d.goals.steps ? "Goal met." : `${n(d.goals.steps - d.steps)} to go.`}`}</p></section>
        <section><header className="k-h"><h2>{b.total === null ? "Active calories" : "Calories burned"}</h2></header><Big v={n(b.total ?? b.active)} unit="kcal" />
          {b.rest !== null ? <ul className="td-burn">{parts.map(([k, v, why]) => <li key={k}><span>{k}<small>{why}</small></span><i><b style={{ width: `${(v / most) * 100}%` }} /></i><em>{n(v)}</em></li>)}</ul> : <p>{b.total !== null ? "As counted by your phone. To split it into rest and movement" : "For the whole day's burn"} SAGE needs your {d.needs.join(", ").replace(/, ([^,]*)$/, " and $1")}. <button type="button" className="ft-link" onClick={() => see("food")}>Add it</button></p>}</section>
        <section><header className="k-h"><h2>Eaten</h2></header><Big v={n(d.eaten.kcal)} unit={d.eaten.want ? `of ${n(d.eaten.want)}` : "kcal"} /><Bar of={d.eaten.want ? d.eaten.kcal / d.eaten.want : null} /><p>{d.eaten.protein} g protein. <button type="button" className="ft-link" onClick={() => see("food")}>Log food</button></p></section>
        <section><header className="k-h"><h2>Gym</h2></header><span className="k-big td-gym">{live.live?.name ?? did?.title ?? planned?.name ?? (off ? "Rest day" : next)}</span><p>{live.live ? "Under way." : did ? `${did.exercises.reduce((a, e) => a + e.sets, 0)} sets done.` : gym.ready ? sayWeek(gym.sessions, gym.today) : "Loading your week"}</p><button type="button" className="act go" onClick={() => see("gym")}><Play aria-hidden /> {live.live ? "Carry on" : did ? "Open the gym" : "Go to the gym"}</button></section>
      </div>
      <div className="td-two">
        <Water s={s} d={d} />
        <section><header className="k-h"><h2>Burned, by day</h2>{d.burn.restDay !== null && <span>{n(d.burn.restDay)} of it at rest</span>}</header><Trend bars dots={d.days.map((x) => ({ at: DAY.format(new Date(x.day)), tick: TICK.format(new Date(x.day)), v: x.total ?? (x.active || null) }))} label="Calories burned by day" say={(v) => `${n(v)}`} height={190} />
          <header className="k-h td-h2"><h2>Steps, by day</h2></header><Trend bars dots={d.days.map((x) => ({ at: DAY.format(new Date(x.day)), tick: TICK.format(new Date(x.day)), v: x.steps }))} target={{ v: d.goals.steps, text: n(d.goals.steps) }} label="Steps by day" say={n} height={170} />
          <p className="k-note">Calories are worked out from your size, steps and workouts, or taken from your phone when it counted more. Treat them as a good guess. Days with nothing recorded are left blank.</p></section>
      </div>
      <Links heard={d.heard} float={<Float s={s} />} />
    </div>
  );
}
