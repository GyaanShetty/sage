"use client";

import { SayBox } from "@/features/add/say-box";
import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { addDays } from "@/core/habits";
import { RHYTHMS, sayEvery, type Side, type State } from "@/core/upkeep";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { tzDay } from "@/lib/config";
import "./upkeep.css";

const WORDS = {
  people: { read: "Reading your people", none: "Who do you want to keep up with?", sight: "orbits", add: "Add someone", name: "Name", tag: "Who they are", mark: "Spoke today", last: "Last spoke", about: "Say how often you'd like to talk, and SAGE keeps count of how long it has been." },
  house: { read: "Reading the house", none: "What comes round at home?", sight: "radar", add: "Add a job", name: "What needs doing", tag: "Where", mark: "Done today", last: "Last done", about: "Filters, bills by hand, the car wash, the deep clean. Give each one a rhythm, or a date if it only happens once." },
} as const;

const day = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const when = (t: State) => (t.over ? "done" : t.left === null ? "no rhythm" : t.left < 0 ? `${count(-t.left, "day")} late` : t.left === 0 ? "due today" : t.left === 1 ? "due tomorrow" : `in ${t.left} days`);

function Form({ side, was, onSave, onClose }: { side: Side; was?: State; onSave: (body: object) => Promise<string | null>; onClose?: () => void }) {
  const w = WORDS[side];
  const blank = { name: "", tag: "", every: side === "people" ? "14" : "30", due: "", birthday: "", last: "", note: "" };
  const [f, setF] = useState(was ? { name: was.name, tag: was.tag ?? "", every: String(was.every), due: was.due ?? "", birthday: was.birthday ? `2024-${was.birthday}` : "", last: "", note: was.note ?? "" } : blank);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const rhythms = [...new Set([...RHYTHMS[side], ...(was?.every ? [was.every] : [])])].sort((a, b) => a - b);
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const no = await onSave({ ...f, id: was?.id, every: Number(f.every) });
    setBusy(false); setError(no);
    if (!no) { if (onClose) onClose(); else setF(blank); }
  }
  return (
    <>
    {!was && <SayBox form={side === "people" ? "person" : "job"} place={side === "people" ? "Riya from school, birthday 4 March, every two weeks" : "Change the water filter every three months"} onFill={([i]) => setF((x) => { const got = Object.fromEntries(Object.entries(i.values).map(([k, x]) => [k, String(x)])), every = Number(got.every); return { ...x, ...got, ...(every ? { every: String(rhythms.reduce((a, b) => (Math.abs(b - every) < Math.abs(a - every) ? b : a))) } : got.due ? { every: "0" } : {}) }; })} />}
    <form className="upk-form" onSubmit={save}>
      <label className="wide">{w.name}<input className="fld" value={f.name} onChange={put("name")} maxLength={60} required autoFocus={!!was} /></label>
      <label>{w.tag}<input className="fld" value={f.tag} onChange={put("tag")} maxLength={40} /></label>
      <label>How often<select className="fld" value={f.every} onChange={put("every")}>{rhythms.map((n) => <option key={n} value={n}>{sayEvery(n)}</option>)}<option value="0">{side === "people" ? "no rhythm" : "just once"}</option></select></label>
      {side === "house" && f.every === "0" && <label>By<input className="fld" type="date" value={f.due} onChange={put("due")} /></label>}
      {side === "people" && <label>Birthday<input className="fld" type="date" value={f.birthday} onChange={put("birthday")} /></label>}
      {!was && <label>{w.last}<input className="fld" type="date" max={tzDay()} value={f.last} onChange={put("last")} /></label>}
      <label className="wide">Notes<input className="fld" value={f.note} onChange={put("note")} maxLength={400} /></label>
      <div className="wide upk-do"><button className="act go" type="submit" disabled={busy || !f.name.trim()}>{was ? "Save" : <><Plus aria-hidden /> {w.add}</>}</button>{onClose && <button className="act" type="button" onClick={onClose}>Cancel</button>}</div>
      {error && <p className="wide upk-err" role="alert">{error}</p>}
    </form>
    </>
  );
}

/** A year of it, a cell a week. */
function Year({ t }: { t: State }) {
  const today = tzDay();
  return <div className="upk-year" role="img" aria-label={`${count(t.days.filter((d) => d > addDays(today, -364)).length, "time")} in a year`}>{Array.from({ length: 52 }, (_, i) => { const to = addDays(today, (i - 51) * 7), from = addDays(to, -6); return <i key={i} className={t.days.some((d) => d >= from && d <= to) ? "on" : ""} />; })}</div>;
}

export function UpkeepView({ side }: { side: Side }) {
  const w = WORDS[side], url = `/api/upkeep?side=${side}`;
  const feed = useFeed<State[]>(url, { everyMs: 5 * 60_000, scopes: [side] });
  const [edit, setEdit] = useState<string | null>(null), [open, setOpen] = useState(false), [error, setError] = useState("");
  const list = feed.data, today = tzDay();

  const send = async (method: string, body?: object, query = ""): Promise<string | null> => {
    const r = await fetch(url + query, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) return r?.error ?? "Not saved. Try again.";
    notifyDataChanged(side);
    return null;
  };
  const mark = async (t: State) => { sound.tick(); setError((await send("POST", { action: "mark", id: t.id, on: !t.days.includes(today) })) ?? ""); };

  if (!list) return <div className="pg"><PageHead title={feed.failed ? "This could not be read" : w.read} />{feed.failed && <Standby sight={w.sight} title="The database did not answer">Nothing is lost. This page tries again by itself.</Standby>}</div>;

  const live = list.filter((t) => !t.over), due = live.filter((t) => t.left !== null && t.left <= 0), late = due.filter((t) => t.left! < 0);
  const cakes = list.filter((t) => t.cake !== null).sort((a, b) => a.cake! - b.cake!);
  const next = live.find((t) => t.left !== null && t.left > 0);
  const title = !list.length ? w.none : side === "people" ? (due.length ? `${due.length} to get in touch with` : "In touch with everyone") : due.length ? `${count(due.length, "job")} due` : "The house is in order";

  return (
    <div className="pg upk">
      <PageHead title={title} facts={list.length ? [late.length > 0 && `${late.length} late`, next && `Next is ${next.name}, ${when(next)}`, cakes[0] && `${cakes[0].name}'s birthday ${cakes[0].cake === 0 ? "is today" : `in ${count(cakes[0].cake!, "day")}`}`] : []}>
        {list.length > 0 && !open && <button className="act go" onClick={() => setOpen(true)}><Plus aria-hidden /> {w.add}</button>}
      </PageHead>
      {error && <p className="upk-err" role="alert">{error}</p>}
      {(open || !list.length) && <Box title={list.length ? w.add : undefined}>{!list.length && <p className="upk-about">{w.about}</p>}<Form side={side} onSave={(b) => send("POST", b)} onClose={list.length ? () => setOpen(false) : undefined} /></Box>}
      {list.length > 0 && (
        <ul className="upk-list">
          {list.map((t) => edit === t.id
            ? <li key={t.id} className="ed"><Form side={side} was={t} onSave={(b) => send("POST", b)} onClose={() => setEdit(null)} /></li>
            : (
              <li key={t.id} className={t.over ? "over" : ""}>
                <button className={`upk-tick${t.days.includes(today) ? " on" : ""}`} onClick={() => void mark(t)} aria-pressed={t.days.includes(today)} aria-label={`${w.mark}: ${t.name}`} title={w.mark}><Check strokeWidth={2.4} aria-hidden /></button>
                <div className="upk-what"><b>{t.name}</b><span>{[t.tag, t.every ? sayEvery(t.every) : t.due ? `once, by ${day(t.due)}` : null, t.birthday && `birthday ${day(`2024-${t.birthday}`)}`].filter(Boolean).join(", ")}</span>{t.note && <span>{t.note}</span>}</div>
                <div className="upk-when"><b className={!t.over && t.left !== null && t.left < 0 ? "bad" : ""}>{when(t)}</b><span>{t.last ? `last ${day(t.last)}` : "not yet"}</span></div>
                <Year t={t} />
                <div className="upk-acts">
                  <button className="act icon" onClick={() => setEdit(t.id)} aria-label={`Change ${t.name}`}><Pencil aria-hidden /></button>
                  <button className="act icon" onClick={async () => setError((await send("DELETE", undefined, `&id=${encodeURIComponent(t.id)}`)) ?? "")} aria-label={`Remove ${t.name}`} title="To the trash, for 30 days"><Trash2 aria-hidden /></button>
                </div>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
