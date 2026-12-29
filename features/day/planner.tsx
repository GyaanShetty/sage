"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Clock, Plus } from "lucide-react";
import { readDay, turnOver } from "@/core/day/plan";
import { TZ, tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ });
const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const sayAt = (d: Date) => clock.format(d).replace(/\b(am|pm)\b/i, (x) => x.toUpperCase());

/**
 * The day, typed the way you would say it.
 *
 * Each thing shows as you write it, with the time SAGE took from it. A time it
 * had to guess at has a question mark, and pressing it turns morning to evening.
 */
export function Planner() {
  const [text, setText] = useState(""), [flip, setFlip] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const plan = useMemo(() => readDay(text, TZ), [text]);
  const items = plan.map((p) => ({ ...p, at: p.at && flip[p.title] ? turnOver(p.at, TZ) : p.at }));
  useEffect(() => { if (!said?.ok) return; const t = setTimeout(() => setSaid(null), 6000); return () => clearTimeout(t); }, [said]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!items.length || busy) return;
    setBusy(true); setSaid(null);
    const lost: string[] = [];
    for (const p of items) {
      const r = await fetch("/api/task", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: p.title.slice(0, 200), ...(p.at ? { dueAt: p.at.toISOString() } : {}) }) }).then((x) => x.json()).catch(() => null);
      if (!r?.ok) lost.push(p.title);
    }
    setBusy(false);
    if (lost.length < items.length) { notifyDataChanged("tasks"); sound.success(); }
    if (lost.length) setSaid({ ok: false, text: `Not saved: ${lost.join(", ")}. Try again.` });
    else setSaid({ ok: true, text: items.length === 1 ? `${items[0].title} is in.` : `${items.length} things are in.` });
    // Only what was lost is left in the box, so pressing Add again can't double the rest.
    setText(lost.join(", ")); if (!lost.length) setFlip({});
  };

  return (
    <form className="hd-plan" onSubmit={add}>
      <div className="hd-ask">
        <input value={text} onChange={(e) => { setText(e.target.value); setSaid(null); }} placeholder="gym at 8, call Sam at 9, rent on friday" aria-label="Say what the day holds" autoComplete="off" maxLength={600} />
        <button type="submit" disabled={!items.length || busy}>{busy ? <i className="spin-b" aria-hidden /> : <Plus aria-hidden />} Add</button>
      </div>
      <div className="hd-chips" aria-live="polite">
        {items.map((p, i) => {
          const when = p.at ? `${tzDay(p.at) === tzDay(new Date()) ? "today" : date.format(p.at)}${p.timed ? `, ${sayAt(p.at)}` : ""}` : "any time";
          return p.timed && p.at
            ? <button type="button" key={`${p.title}-${i}`} onClick={() => setFlip((f) => ({ ...f, [p.title]: !f[p.title] }))} title="Turn morning to evening"><Clock aria-hidden /><b>{p.title}</b>{when}{p.guessed && !(p.title in flip) ? "?" : ""}</button>
            : <span key={`${p.title}-${i}`}><b>{p.title}</b>{when}</span>;
        })}
        {!items.length && said && <p className={said.ok ? "" : "k-err"} role={said.ok ? "status" : "alert"}>{said.text}</p>}
      </div>
      {items.length > 0 && said && !said.ok && <p className="k-err" role="alert">{said.text}</p>}
    </form>
  );
}
