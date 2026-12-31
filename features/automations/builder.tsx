"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Check, Plus, X } from "lucide-react";
import { DAILY_WHEN, DOES, EVENTS, keyOf, STEPS, TRIGGERS, type Condition, type Doing, type EventKind, type Recipe, type Step, type Trigger, type TriggerKey } from "@/core/automation/recipe";
import type { Link } from "@/core/connect/apps";
import { fromUtc, toUtc } from "@/lib/clock";
import { TZ } from "@/lib/config";
import { sound } from "@/lib/sound";
import { call } from "./call";
import { STEP_ICON } from "./icons";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const GROUPS = [...new Set(Object.values(TRIGGERS).map((t) => t.group))];
const MATCH: Partial<Record<TriggerKey, string>> = { task_done: "Only if the task has", spent: "Only at", income: "Only from", habit: "Only this habit", reminder: "Only if it says" };
/** What the curly names stand for, said the way a person would. */
const MEANS: Record<string, string> = { what: "what happened", answer: "what SAGE wrote", title: "title", text: "text", amount: "amount", merchant: "shop", category: "category", from: "who from", habit: "habit", date: "today's date" };

function fresh(k: TriggerKey): Trigger {
  if (k === "daily") return { type: "daily", time: toUtc("08:00", TZ) };
  if (k === "hook") return { type: "hook", n: 1 };
  if ((EVENTS as readonly string[]).includes(k)) return { type: "event", on: k as EventKind };
  return { type: "condition", when: (DAILY_WHEN as readonly string[]).includes(k) ? (k as Condition) : "task_overdue", ...(TRIGGERS[k].start !== undefined ? { threshold: TRIGGERS[k].start } : {}) };
}

export function Builder({ id, recipe, missing, links, hook, got, toApps, close }: { id?: string; recipe: Recipe; missing?: boolean; links: Link[]; hook: string | null; got?: string[]; toApps: () => void; close: () => void }) {
  const router = useRouter(), uid = useId();
  const [name, setName] = useState(recipe.name), [t, setT] = useState<Trigger>(recipe.trigger), [steps, setSteps] = useState<(Step & { k: number })[]>(() => recipe.steps.map((s, k) => ({ ...s, k })));
  const next = useRef(recipe.steps.length), [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  // It opens at the top of the page, and the button that opened it can be a long way down.
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => { const el = box.current; el?.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.75 ? "start" : "center" }); }, []);
  const key = keyOf(t), about = TRIGGERS[key], ready = links.filter((l) => l.ready);
  const set = (k: number, p: Partial<Step>) => setSteps((all) => all.map((s) => (s.k === k ? { ...s, ...p } : s)));
  const add = (what: Doing) => { sound.tick(); const wrote = steps.some((s) => s.do === "do" || s.do === "write"); setSteps((all) => [...all, { k: next.current++, do: what, text: what === "do" || what === "write" ? "" : wrote ? "{answer}" : "{what}", ...(what === "send" && ready[0] ? { to: ready[0].id } : {}) }]); };
  const pickWhen = (k: TriggerKey) => { setT(fresh(k)); if (k === "hook") setSteps((all) => all.map((s) => (s.do === "do" ? { ...s, do: "write" } : s))); };
  const save = async () => {
    setBusy(true); setBad(null);
    const body = { name, trigger: t, steps: steps.map(({ k: _k, ...s }) => { void _k; return s; }) };
    const r = await call(id ? `/api/automation/${id}` : "/api/automation", id ? "PATCH" : "POST", body);
    setBusy(false);
    if (!r.ok) { setBad(r.error ?? "That did not save."); return; }
    sound.blip(); router.refresh(); close();
  };
  return (
    <form ref={box} className="au-build" aria-label={id ? `Change ${recipe.name}` : "A new automation"} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <section className="au-when">
        <h2>When</h2>
        <select className="fld" aria-label="When" value={key} onChange={(e) => pickWhen(e.target.value as TriggerKey)}>{GROUPS.map((g) => <optgroup key={g} label={g}>{(Object.keys(TRIGGERS) as TriggerKey[]).filter((k) => TRIGGERS[k].group === g).map((k) => <option key={k} value={k}>{TRIGGERS[k].ask}</option>)}</optgroup>)}</select>
        {t.type === "daily" && <>
          <label className="au-line"><span>At</span><input className="fld" type="time" required value={fromUtc(t.time, TZ)} onChange={(e) => e.target.value && setT({ ...t, time: toUtc(e.target.value, TZ) })} /></label>
          <div className="au-days" role="group" aria-label="On these days">{[1, 2, 3, 4, 5, 6, 0].map((d) => { const on = !t.days?.length || t.days.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => { const all = t.days?.length ? t.days : [0, 1, 2, 3, 4, 5, 6], days = on ? all.filter((x) => x !== d) : [...all, d]; if (days.length) { const { days: _d, ...rest } = t; void _d; setT(days.length === 7 ? rest : { ...rest, days: days.sort() }); } }}>{DAYS[d]}</button>; })}</div>
        </>}
        {t.type === "condition" && about.unit && <label className="au-line"><input className="fld" type="number" min={0} required value={t.threshold ?? ""} onChange={(e) => setT({ ...t, threshold: e.target.value === "" ? undefined : Number(e.target.value) })} /><span>{about.unit}</span></label>}
        {t.type === "event" && <>
          {about.unit && <label className="au-line"><input className="fld" type="number" min={0} placeholder="Any" value={t.over ?? ""} onChange={(e) => setT({ ...t, over: e.target.value === "" ? undefined : Number(e.target.value) })} /><span>{about.unit}</span></label>}
          <label className="au-field"><span>{MATCH[key]}</span><input className="fld" value={t.match ?? ""} maxLength={60} placeholder="Anything" onChange={(e) => setT({ ...t, match: e.target.value || undefined })} /></label>
        </>}
        {t.type === "hook" && <p className="k-note">{hook ? "It keeps the address it has." : "Save it to get its address. Paste that into the other app, as a POST."} {got?.length ? `The last call had ${got.slice(0, 8).join(", ")}.` : "The first call shows you what the other app sends."}</p>}
        {t.type === "condition" && <p className="k-note">Checked by the clock, and at most once every six hours.</p>}
        <label className="au-field"><span>Name</span><input className="fld" value={name} maxLength={80} placeholder="SAGE names it if you don't" onChange={(e) => setName(e.target.value)} /></label>
      </section>

      <section className="au-steps">
        <h2>Then</h2>
        <ol>{steps.map((s, i) => {
          const wrote = steps.slice(0, i).some((x) => x.do === "do" || x.do === "write"), Icon = STEP_ICON[s.do], box = `${uid}-${s.k}`;
          const chips = s.do === "do" ? [] : [...(wrote ? ["answer"] : []), ...(t.type === "event" || t.type === "hook" ? ["what"] : []), ...(t.type === "hook" && got?.length ? got.slice(0, 8) : about.gives), "date"];
          const put = (k: string) => { const el = document.getElementById(box) as HTMLTextAreaElement | null, at = el?.selectionStart ?? s.text.length; set(s.k, { text: `${s.text.slice(0, at)}{${k}}${s.text.slice(el?.selectionEnd ?? at)}` }); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + k.length + 2, at + k.length + 2); }); };
          return (
            <li key={s.k}>
              <i className="au-dot" aria-hidden><Icon /></i>
              <div>
                <div className="au-pick">
                  <select className="fld" aria-label={`Step ${i + 1}`} value={s.do} onChange={(e) => { const what = e.target.value as Doing; set(s.k, { do: what, to: what === "send" ? s.to ?? ready[0]?.id : undefined, ...(s.text ? {} : what === "do" || what === "write" ? {} : { text: wrote ? "{answer}" : "{what}" }) }); }}>{DOES.filter((d) => d !== "do" || t.type !== "hook").map((d) => <option key={d} value={d}>{STEPS[d].ask}</option>)}</select>
                  {s.do === "send" && (ready.length ? <select className="fld" aria-label="Which app" required value={ready.some((l) => l.id === s.to) ? s.to : ""} onChange={(e) => set(s.k, { to: e.target.value })}><option value="" disabled>Choose an app</option>{ready.map((l) => <option key={l.id} value={l.id}>{l.name}, {l.hint}</option>)}</select> : <button type="button" className="act go" onClick={toApps}>Connect an app first</button>)}
                  <span>{i > 0 && <button type="button" className="act icon" aria-label={`Move step ${i + 1} up`} title="Move up" onClick={() => setSteps((all) => { const c = [...all]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })}><ArrowUp aria-hidden /></button>}
                    {steps.length > 1 && <button type="button" className="act icon" aria-label={`Remove step ${i + 1}`} title="Remove" onClick={() => setSteps((all) => all.filter((x) => x.k !== s.k))}><X aria-hidden /></button>}</span>
                </div>
                <textarea id={box} className="fld" aria-label={STEPS[s.do].ask} required rows={s.do === "do" ? 4 : 2} maxLength={STEPS[s.do].max} value={s.text} placeholder={STEPS[s.do].hint} onChange={(e) => set(s.k, { text: e.target.value })} />
                {chips.length > 0 && <p className="au-chips"><span>Put in</span>{[...new Set(chips)].map((c) => <button key={c} type="button" onClick={() => put(c)}>{MEANS[c] ?? c}</button>)}</p>}
              </div>
            </li>
          );
        })}</ol>
        {steps.length < 6 && <p className="au-add"><Plus aria-hidden />{DOES.filter((d) => d !== "do" || t.type !== "hook").map((d) => <button key={d} type="button" onClick={() => add(d)}>{STEPS[d].ask}</button>)}</p>}
      </section>

      <footer>
        <p role="status">{bad ? <span className="bad">{bad}</span> : missing && !steps.some((s) => s.do === "send" && s.to) ? "One step sends to an app you haven't connected yet." : null}</p>
        <button type="button" className="act" onClick={close}>Cancel</button>
        <button className="act go" disabled={busy}>{busy ? <i className="spin-b" /> : <Check aria-hidden />}{id ? "Save" : "Switch it on"}</button>
      </footer>
    </form>
  );
}
