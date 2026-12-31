"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowUpRight, Bell, Boxes, Briefcase, CalendarPlus, Check, CheckSquare, CircleDollarSign, GraduationCap, HeartPulse, House, Landmark, NotebookPen, Receipt, Repeat, Scale, TrendingUp, UserRound, Vault, X, type LucideIcon,
} from "lucide-react";
import { KINDS } from "@/core/assets";
import { cleanValue, formAt, FORMS, missingFrom, requestFor, type Filled, type Form, type Values } from "@/core/fill";
import { usePathname } from "next/navigation";
import { tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { Field } from "./field";
import { SayBox } from "./say-box";
import { useAdd } from "./store";
import "@/components/page.css";
import "./add.css";

const ICON: Record<string, LucideIcon> = {
  expense: Receipt, income: CircleDollarSign, balance: Landmark, task: CheckSquare, reminder: Bell, event: CalendarPlus, note: NotebookPen, body: HeartPulse, habit: Repeat, exam: GraduationCap,
  application: Briefcase, decision: Scale, asset: Vault, holding: TrendingUp, product: Boxes, person: UserRound, job: House,
};
const TASTE = ["Spent 240 on lunch and got 5,000 from Dad", "Gym at 7 tomorrow", "HDFC has 42,000 in it", "DBMS paper on the 14th, units 1 to 4"];

/** An asset has a dozen things that could be said about it. Only its own kind's are asked. */
const shown = (form: Form, v: Values) => form.id !== "asset" ? form.fields : form.fields.filter((f) => f.key === "kind" || f.key === "name" || KINDS.find((k) => k.id === v.kind)?.fields.some((x) => x.key === f.key));

export async function send(form: Form, v: Values): Promise<{ ok: true; said: string } | { ok: false; error: string }> {
  const clean: Values = {};
  for (const f of shown(form, v)) { const c = cleanValue(f, v[f.key]); if (c !== null && c !== false) clean[f.key] = c; else if (v[f.key] !== undefined && v[f.key] !== "" && c === null) return { ok: false, error: `${f.label} can't be read.` }; }
  const left = missingFrom(form, clean);
  if (left.length) return { ok: false, error: `Still needs ${left.map((k) => form.fields.find((f) => f.key === k)?.label.toLowerCase()).join(" and ")}.` };
  const r = requestFor(form.id, clean, (day, hour) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).toISOString());
  if (!r) return { ok: false, error: "There is nowhere to put that." };
  const j = await fetch(r.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r.body) }).then((x) => x.json()).catch(() => null);
  if (!j?.ok) return { ok: false, error: j?.error ?? "That didn't save. Try once more." };
  notifyDataChanged(form.scope);
  return { ok: true, said: j.data?.said ?? "Saved" };
}

/** What was spent or came in is today's unless it says otherwise, and the box should show that. */
const opening = (i: Filled): Values => (i.form === "expense" || i.form === "income" ? { date: tzDay(), ...i.values } : i.values);

function Card({ item, onGone, only }: { item: Filled; onGone: () => void; only: boolean }) {
  const form = formAt(item.form)!, Icon = ICON[form.id], [v, setV] = useState<Values>(() => opening(item)), [state, setState] = useState<"" | "busy" | "in">(""), [said, setSaid] = useState(""), [tried, setTried] = useState(false), hide = useAdd((s) => s.hide);
  const left = missingFrom(form, v), box = useRef<HTMLFormElement>(null);
  const save = async () => {
    if (state) return;
    setTried(true); setState("busy"); setSaid("");
    const r = await send(form, v);
    if (r.ok) { setState("in"); setSaid(r.said); sound.chime(); } else { setState(""); setSaid(r.error); box.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus(); }
  };
  if (state === "in") return <div className="ad-card in" role="status"><Check aria-hidden /><b>{form.name}</b><span>{said}</span><Link href={form.page} onClick={hide}>Open <ArrowUpRight aria-hidden /></Link></div>;
  return (
    <form ref={box} className="ad-card" onSubmit={(e) => { e.preventDefault(); void save(); }} aria-label={form.name}>
      <h3><Icon aria-hidden />{form.name}{!only && <button type="button" onClick={onGone} aria-label={`Leave out ${form.name.toLowerCase()}`}><X aria-hidden /></button>}</h3>
      <div className="ad-fields">{shown(form, v).map((f) => <Field key={f.key} f={f} v={v[f.key]} wrong={tried && left.includes(f.key)} set={(x) => setV((was) => { const next = { ...was }; if (x === undefined) delete next[f.key]; else next[f.key] = x; return next; })} />)}</div>
      <div className="ad-foot"><p role={said ? "alert" : undefined}>{said}</p><button className="act go" disabled={state === "busy"}>{state ? <i className="spin-b" /> : <Check aria-hidden />} Save</button></div>
    </form>
  );
}

/** Say anything, or pick what it is. Everything is shown before it is saved. */
export default function Sheet() {
  const { form: asked, items: given, hide } = useAdd(), path = usePathname(), from = useRef(path), box = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(asked), [items, setItems] = useState<Filled[]>(given.length ? given : asked ? [{ form: asked, values: {}, missing: [] }] : []), [round, setRound] = useState(0), [by, setBy] = useState("");
  // Opening a dialog lands on its first button, which here is Close. The words come first.
  useEffect(() => { box.current?.showModal(); if (!matchMedia("(pointer: coarse)").matches) box.current?.querySelector<HTMLElement>(".ad-say textarea, .ad-fields input")?.focus(); }, []);
  // Read back and ready to go: Enter again saves it.
  useEffect(() => { if (round) box.current?.querySelector<HTMLElement>(".ad-card:not(.in) .ad-foot .go")?.focus({ preventScroll: true }); }, [round]);
  useEffect(() => { if (path !== from.current) hide(); }, [path, hide]);
  const back = () => { setForm(null); setItems([]); setBy(""); };
  // The page you are on first: what it holds is usually what you came to add.
  const here = FORMS.filter((f) => f.page.split("?")[0] === path), rest = FORMS.filter((f) => !here.includes(f));
  return (
    <dialog ref={box} className="ad" aria-labelledby="ad-t" onClose={hide} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
      <div className="ad-in">
        <header>{items.length > 0 && <button onClick={back} aria-label="Back to the list"><ArrowLeft aria-hidden /></button>}<h2 id="ad-t">{form ? formAt(form)?.name : items.length ? (items.length > 1 ? `${items.length} things to check` : "Check it, then save") : "Add anything"}</h2><button onClick={() => box.current?.close()} aria-label="Close"><X aria-hidden /></button></header>
        <SayBox autoFocus form={form ?? undefined} place={form ? "Say it in a sentence and the form fills in" : "Say it, type it, or photograph it"} onFill={(got, how) => { setItems(got); setBy(how); setRound((n) => n + 1); }} />
        {!items.length ? (
          <>
            <div className="ad-taste" role="group" aria-label="For example">{TASTE.map((t) => <span key={t}>{t}</span>)}</div>
            <ul className="ad-list">{[...here, ...rest].map((f) => { const Icon = ICON[f.id]; return <li key={f.id}><button className={here.includes(f) ? "here" : ""} onClick={() => { sound.tick(); setForm(f.id); setItems([{ form: f.id, values: {}, missing: [] }]); }}><Icon aria-hidden />{f.name}</button></li>; })}</ul>
          </>
        ) : (
          <div className="ad-cards">
            {items.map((i, n) => <Card key={`${round}.${n}.${i.form}`} item={i} only={items.length === 1} onGone={() => setItems(items.filter((x) => x !== i))} />)}
            {by && <p className="ad-by">{by === "ai" ? "Read by the model. Nothing is saved until you press Save." : "Read by rule, without the model, so check the fields."}</p>}
          </div>
        )}
      </div>
    </dialog>
  );
}
