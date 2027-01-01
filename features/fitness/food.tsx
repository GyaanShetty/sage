"use client";

import { tzDay } from "@/lib/config";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Camera, Plus, ScanBarcode, X } from "lucide-react";
import { ACTIVE, allowed, closers, DAYS, DIETS, FOODS, many, readFood, sayFood, total, type Eats, type Food, type Goal, type Read } from "@/core/fitness/food";
import { shrink } from "@/features/ask/shrink";
import { askSage } from "@/features/ask/store";
import { sound } from "@/lib/sound";
import { notifyDataChanged } from "@/lib/live";
import { Packet } from "./packet";
import type { FitState } from "./use-fit";

const EATS: [Eats, string][] = [["veg", "Vegetarian"], ["egg", "With eggs"], ["all", "Everything"]], GOALS: [Goal, string][] = [["gain", "Gain"], ["keep", "Stay"], ["lose", "Lose"]];
const n0 = (n: number) => Math.round(n).toLocaleString("en-IN"), ago = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** Height, weight, age and how much you move. Nothing here is asked for twice, and none of it leaves your database. */
function About({ fit, close }: { fit: FitState; close: () => void }) {
  const f = fit.profile.facts, [v, setV] = useState({ heightCm: String(f.heightCm ?? ""), weightKg: String(fit.kg ?? ""), age: f.born ? String(fit.year - f.born) : "", sex: f.sex, active: f.active, goal: f.goal }), [bad, setBad] = useState(""), [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const h = Number(v.heightCm), w = Number(v.weightKg), a = Number(v.age);
    if (!(h >= 120 && h <= 230)) return setBad("Height is in centimetres, between 120 and 230.");
    if (!(w >= 30 && w <= 300)) return setBad("Weight is in kilos, between 30 and 300.");
    if (!(a >= 13 && a <= 100)) return setBad("Age has to be between 13 and 100.");
    setBad(""); setBusy(true);
    // The scale's own record wins over what is typed here, so a new weight goes there as well.
    const wrote = w === fit.kg || (await fetch("/api/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ weightKg: w }) }).then((r) => r.json()).catch(() => null))?.ok;
    const ok = wrote && (await fit.change({ facts: { heightCm: h, weightKg: w, born: fit.year - Math.round(a), sex: v.sex, active: v.active, goal: v.goal } }));
    setBusy(false); notifyDataChanged("health");
    if (ok) { sound.success(); close(); } else setBad("That did not save. Try it again.");
  };
  const num = (k: "heightCm" | "weightKg" | "age", label: string, unit: string) => <label><span>{label}</span><span className="ft-unit"><input className="fld" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(/[^\d.]/g, "") })} aria-label={`${label}, ${unit}`} /><i>{unit}</i></span></label>;
  return (
    <form className="ft-about" onSubmit={(e) => void save(e)}>
      {num("heightCm", "Height", "cm")}{num("weightKg", "Weight", "kg")}{num("age", "Age", "years")}
      <label><span>Sex, for the formula</span><select className="fld" value={v.sex} onChange={(e) => setV({ ...v, sex: e.target.value as typeof v.sex })}><option value="">Rather not say</option><option value="male">Male</option><option value="female">Female</option></select></label>
      <label className="w2"><span>A normal week</span><select className="fld" value={v.active} onChange={(e) => setV({ ...v, active: Number(e.target.value) as typeof v.active })}>{ACTIVE.map(([s], i) => <option key={s} value={i}>{s}</option>)}</select></label>
      <div className="w2"><span>Weight should</span><div className="pick" role="group" aria-label="Weight should">{GOALS.map(([k, s]) => <button key={k} type="button" aria-pressed={v.goal === k} onClick={() => setV({ ...v, goal: k })}>{s}</button>)}</div></div>
      <div className="ft-about-go"><button className="act go" disabled={busy}>Work it out</button>{fit.profile.set.facts && <button type="button" className="act" onClick={close}>Cancel</button>}</div>
      {bad && <p className="k-err" role="alert">{bad}</p>}
    </form>
  );
}

function Meter({ name, v, of, unit, floor }: { name: string; v: number; of: number | null; unit: string; floor?: boolean }) {
  const over = of !== null && v > of && !floor;
  return <div className="ft-meter"><span>{name}</span><b>{n0(v)}{of !== null && <small> of {n0(of)} {unit}</small>}{of === null && <small> {unit}</small>}</b><i aria-hidden><u style={{ width: `${of ? Math.min(100, (v / of) * 100) : 0}%` }} /></i><em>{of === null ? "" : over ? `${n0(Math.round(v) - Math.round(of))} over` : v >= of ? "there" : `${n0(Math.round(of) - Math.round(v))} to go`}</em></div>;
}

/** Fourteen days against the target, one bar to a day. */
function Fortnight({ fit, k, name, unit, target }: { fit: FitState; k: "kcal" | "protein"; name: string; unit: string; target: number | null }) {
  // The log can land after the figures around it, and until then it has no day of its own.
  const now = fit.today || tzDay(), days = Array.from({ length: 14 }, (_, i) => ago(now, 13 - i)).map((day) => { const items = day === fit.today ? fit.items : fit.days.find((d) => d.day === day)?.items; return { day, v: items?.length ? total(items)[k] : null }; });
  const had = days.filter((d) => d.v !== null), top = Math.max(target ? target * 1.15 : 1, ...had.map((d) => d.v!)), mean = had.length ? had.reduce((a, d) => a + d.v!, 0) / had.length : null;
  const [over, setOver] = useState<number | null>(null), at = over === null ? null : days[over];
  return (
    <section className="ft-fort">
      <header className="k-h"><h3>{name}, 14 days</h3><span>{at ? `${new Date(`${at.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}: ${at.v === null ? "nothing logged" : `${n0(at.v)} ${unit}`}` : mean === null ? "nothing logged yet" : `${n0(mean)} ${unit} on the days you logged`}</span></header>
      <div role="img" aria-label={`${name}, oldest first: ${days.map((d) => (d.v === null ? "none" : n0(d.v))).join(", ")}`} onPointerLeave={() => setOver(null)}>
        {target && <hr style={{ bottom: `${(target / top) * 100}%` }} />}
        {days.map((d, i) => <span key={d.day} onPointerEnter={() => setOver(i)}><i className={d.day === now ? "now" : ""} style={{ height: `${d.v === null ? 0 : Math.max(2, (d.v / top) * 100)}%` }} /></span>)}
      </div>
    </section>
  );
}

const sumLine = (s: { kcal: number; protein: number }) => `${n0(s.kcal)} kcal, ${n0(s.protein)} g protein`;

export function Eating({ fit }: { fit: FitState }) {
  const { target: t, sum, items } = fit, [edit, setEdit] = useState(false), [text, setText] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ bad?: boolean; text: string } | null>(null), [maybe, setMaybe] = useState<Read[] | null>(null);
  const [find, setFind] = useState(""), [day, setDay] = useState<Eats | null>(null), pic = useRef<HTMLInputElement>(null), [scan, setScan] = useState(false);
  useEffect(() => { if (new URLSearchParams(location.search).has("scan")) { setScan(true); history.replaceState(null, "", "/fitness?see=food"); } }, []);
  const eats = fit.profile.eats, live = useMemo(() => (text.trim() ? readFood(text) : null), [text]);
  const put = (got: Read[], what?: string) => { fit.add(got); sound.success(); setSaid({ text: `${what ?? got.map(sayFood).join(", ")}, in.` }); };
  const add = async (e: FormEvent) => {
    e.preventDefault(); if (!live || busy || !fit.ready) return;
    if (!live.unknown.length) { put(live.got); setText(""); return; }
    setBusy(true); setSaid(null); setMaybe(null);
    const r = await fit.weigh(live.unknown.join(", ")); setBusy(false);
    if (live.got.length) put(live.got);
    if (typeof r === "string") { setSaid({ bad: true, text: r }); setText(live.unknown.join(", ")); } else { setMaybe(r); setText(""); }
  };
  const photo = async (f?: File) => {
    if (!f || busy) return; setBusy(true); setSaid(null); setMaybe(null);
    try { const p = await shrink(f); const r = await fit.weigh(text.trim(), p.url); if (typeof r === "string") setSaid({ bad: true, text: r }); else setMaybe(r); } catch (e) { setSaid({ bad: true, text: (e as Error).message }); }
    setBusy(false); if (pic.current) pic.current.value = "";
  };
  const left = t ? { kcal: t.kcal - sum.kcal, protein: t.protein - sum.protein } : null, close = left ? closers(left, eats) : [], shown = day ?? eats;
  const menu = useMemo(() => DAYS[shown].map((m) => ({ ...m, got: readFood(m.lines).got })), [shown]), whole = total(menu.flatMap((m) => m.got));
  const list = FOODS.filter((f) => allowed(f, eats) && (find.trim() ? true : f.protein >= 3) && (!find.trim() || `${f.name} ${f.words}`.toLowerCase().includes(find.trim().toLowerCase()))).sort((a, b) => (find.trim() ? 0 : b.protein / b.kcal - a.protein / a.kcal)).slice(0, find.trim() ? 40 : 18);
  const one = (f: Food): Read => ({ name: f.name, amount: /^\d/.test(f.unit) ? f.unit : `1 ${f.unit}`, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fibre: f.fibre });
  const setup = fit.ready && (!t || edit);
  return (
    <div className="ft-food">
      {scan && <Packet put={put} close={() => setScan(false)} />}
      {setup && <section className="ft-set"><header><h2>{edit ? "About you" : "How much should you eat?"}</h2><p>Five answers, kept in your own database. The figure they give is an estimate to start from.</p></header><About key={String(fit.kg)} fit={fit} close={() => setEdit(false)} /></section>}
      <div className="ft-cols">
        <section className="ft-day">
          <header className="ft-today"><h2>Today</h2><div className="pick" role="group" aria-label="What you eat">{EATS.map(([k, n]) => <button key={k} type="button" aria-pressed={eats === k} onClick={() => void fit.change({ eats: k })}>{n}</button>)}</div></header>
          <div className="ft-meters"><Meter name="Energy" v={sum.kcal} of={t?.kcal ?? null} unit="kcal" /><Meter name="Protein" v={sum.protein} of={t?.protein ?? null} unit="g" floor /><Meter name="Carbs" v={sum.carbs} of={t?.carbs ?? null} unit="g" /><Meter name="Fat" v={sum.fat} of={t?.fat ?? null} unit="g" /><Meter name="Fibre" v={sum.fibre} of={t?.fibre ?? null} unit="g" floor /></div>
          {t && !edit && <p className="k-note">{t.note || `${n0(t.keep)} kcal holds you at ${fit.kg} kg.${t.kcal !== t.keep ? ` ${n0(Math.abs(t.kcal - t.keep))} ${t.kcal > t.keep ? "more to gain slowly" : "less to lose slowly"}.` : ""} Weigh yourself for a fortnight, and move it by 100 if the scale disagrees.`} <button type="button" className="ft-link" onClick={() => setEdit(true)}>Change this</button></p>}
          <form className="ft-eat" onSubmit={(e) => void add(e)}>
            <input value={text} onChange={(e) => { setText(e.target.value); setSaid(null); }} placeholder="2 roti, dal and 100 g paneer" aria-label="What did you eat?" autoComplete="off" maxLength={400} />
            <input ref={pic} type="file" accept="image/*" hidden onChange={(e) => void photo(e.target.files?.[0])} />
            <button type="button" className="act icon" onClick={() => { sound.tick(); setScan(true); }} disabled={!fit.ready} aria-label="Scan a barcode" title="Scan a barcode"><ScanBarcode aria-hidden /></button>
            <button type="button" className="act icon" onClick={() => pic.current?.click()} disabled={busy} aria-label="Work it out from a photo" title="From a photo"><Camera aria-hidden /></button>
            <button className="act go" disabled={!live || busy || !fit.ready}>{busy ? <i className="spin-b" aria-hidden /> : <Plus aria-hidden />} Add</button>
          </form>
          <div className="ft-heard" aria-live="polite">
            {busy ? <p>Working it out</p> : said?.bad ? <p className="k-err">{said.text}</p> : live ? <p>{live.got.map((g, i) => <span key={i}><b>{sayFood(g)}</b> {sumLine(g)}</span>)}{live.unknown.map((u) => <span key={u}><b>{u}</b> not in the table, SAGE will estimate it</span>)}</p> : said ? <p>{said.text}</p> : null}
            {maybe && <div className="ft-maybe"><p>SAGE&apos;s estimate. Add it if it looks right.</p><ul>{maybe.map((g, i) => <li key={i}><span><b>{g.name}</b> {g.amount}</span><em>{sumLine(g)}</em><button type="button" onClick={() => setMaybe(maybe.filter((_, j) => j !== i))} aria-label={`Leave out ${g.name}`}><X aria-hidden /></button></li>)}</ul><button type="button" className="act go" disabled={!maybe.length} onClick={() => { put(maybe); setMaybe(null); }}>Add {sumLine(total(maybe))}</button><button type="button" className="act" onClick={() => setMaybe(null)}>No</button></div>}
            {fit.wrong && <p className="k-err" role="alert">{fit.wrong} <button type="button" className="ft-link" onClick={fit.retry}>Try again</button></p>}
          </div>
          {items.length ? <ul className="ft-ate">{items.map((x) => <li key={x.id}><span><b>{x.name}</b><small>{x.amount}{x.guess ? ", estimated" : ""}</small></span><em>{n0(x.kcal)}<small> kcal</small></em><em>{n0(x.protein)}<small> g protein</small></em><button type="button" onClick={() => fit.keep(items.filter((y) => y.id !== x.id))} aria-label={`Remove ${x.name}`}><X aria-hidden /></button></li>)}</ul> : <p className="k-note">{fit.ready ? "Nothing yet today. Type it the way you would say it, or press a food below." : fit.failed ? "Your food did not load. Reload the page to try again." : "Loading"}</p>}
<div className="ft-browse">
            <header className="k-h"><h2>{find.trim() ? "Foods" : "Most protein for the calories"}</h2></header>
            <input className="fld ft-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a food" aria-label="Find a food" />
            {list.length ? <ul className="ft-foods">{list.map((f) => <li key={f.name}><button type="button" disabled={!fit.ready} onClick={() => put([one(f)])} aria-label={`Add ${f.name}, ${f.unit}`}><b>{f.name}<small>{f.unit}</small></b><em>{n0(f.kcal)}<small> kcal</small></em><em>{n0(f.protein)}<small> g</small></em><Plus aria-hidden /></button></li>)}</ul> : <p className="k-note">Not in the table. Type it in the box and SAGE will estimate it.</p>}
          </div>
        </section>
        <div className="ft-side"><Fortnight fit={fit} k="protein" name="Protein" unit="g" target={t?.protein ?? null} /><Fortnight fit={fit} k="kcal" name="Energy" unit="kcal" target={t?.kcal ?? null} />
{close.length > 0 && <section className="ft-close"><h3>{n0(t!.protein - Math.round(sum.protein))} g of protein to go. Any one of these would help:</h3><ul>{close.map((c) => <li key={c.food.name}><button type="button" onClick={() => put([{ name: c.food.name, amount: /^\d/.test(c.food.unit) ? `${n0(c.by * c.food.grams)} g` : `${c.by} ${c.by > 1 ? many(c.food.unit) : c.food.unit}`, ...c.sums }])}><b>{c.food.name}</b><span>{/^\d/.test(c.food.unit) ? `${n0(c.by * c.food.grams)} g` : `${c.by} ${c.by > 1 ? many(c.food.unit) : c.food.unit}`}</span><em>+{n0(c.sums.protein)} g, {n0(c.sums.kcal)} kcal</em></button></li>)}</ul></section>}</div>
      </div>
      <section className="ft-menu">
        <header className="k-h"><h2>A day that works</h2><div className="pick" role="group" aria-label="Sample day">{EATS.map(([k, n]) => <button key={k} type="button" aria-pressed={shown === k} onClick={() => setDay(k)}>{n}</button>)}</div></header>
        <ol>{menu.map((m) => <li key={m.meal}><h3>{m.meal}</h3><p>{m.got.map(sayFood).map((x) => <span key={x}>{x[0].toUpperCase() + x.slice(1)}</span>)}</p><em>{sumLine(total(m.got))}</em><button type="button" className="act" disabled={!fit.ready} onClick={() => put(m.got, m.meal)}><Plus aria-hidden /> I ate this</button></li>)}</ol>
        <p className="k-note">{sumLine(whole)}, {n0(whole.fibre)} g of fibre in all.{t ? ` Your own target is ${n0(t.kcal)} kcal and ${t.protein} g.` : ""} Swap anything for what is cooked at home. <button type="button" className="ft-link" onClick={() => askSage({ say: `Plan what I should eat tomorrow. I eat ${eats === "veg" ? "vegetarian" : eats === "egg" ? "vegetarian food and eggs" : "everything"}${t ? `, and I am aiming for ${t.kcal} kcal and ${t.protein} g of protein` : ""}. Use ordinary Indian food.` })}>Ask for a different day</button></p>
      </section>
      <section className="ft-diets">
        <header className="k-h"><h2>Diets, compared</h2></header>
        <ul>{DIETS.map((d) => <li key={d.name}><h3>{d.name}</h3><p>{d.is}</p><dl><div><dt>Good for</dt><dd>{d.good}</dd></div><div><dt>The hard part</dt><dd>{d.hard}</dd></div><div><dt>On the plate</dt><dd>{d.plate}</dd></div>{d.not && <div className="no"><dt>Careful</dt><dd>{d.not}</dd></div>}</dl></li>)}</ul>
      </section>
      <p className="ft-foot">Food values are rounded averages for one ordinary serving. If you are pregnant, have diabetes or kidney trouble, or have ever struggled with eating, take this to a doctor or dietitian and don&apos;t follow a number off a page.</p>
    </div>
  );
}
