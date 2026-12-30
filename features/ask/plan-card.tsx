"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { DayPlan } from "@/core/day/plan-read";
import { TZ, tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import "./ask.css";

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
const patch = (id: string, dueAt: string | null) => fetch(`/api/task/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ dueAt }) }).then((r) => r.json()).then((j) => j?.ok === true).catch(() => false);
const long = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

/** A day with the loose tasks fitted in. Nothing has moved until it is accepted, and then it can be put back. */
export function PlanCard({ plan, onDone }: { plan: DayPlan; onDone?: () => void }) {
  const [out, setOut] = useState<string[]>([]), [state, setState] = useState<"ask" | "busy" | "in" | "back">("ask"), [err, setErr] = useState(""), [did, setDid] = useState<DayPlan["blocks"]>([]);
  const blocks = plan.blocks.filter((b) => !out.includes(b.id));
  // Opened again tomorrow, the times are gone and pressing it would make everything late.
  const old = blocks.some((b) => Date.parse(b.at) < Date.now() - 30 * 60_000) && state === "ask";
  const rows = [...plan.busy.map((b) => ({ ...b, id: "" })), ...blocks].sort((a, b) => a.at.localeCompare(b.at));

  const accept = async () => {
    setState("busy"); setErr("");
    const ok = await Promise.all(blocks.map((b) => patch(b.id, new Date(b.at).toISOString()))), lost = blocks.filter((_, i) => !ok[i]);
    setDid(blocks.filter((_, i) => ok[i])); notifyDataChanged("tasks");
    if (lost.length) setErr(`Not moved: ${lost.map((b) => b.title).join(", ")}.`);
    if (lost.length === blocks.length) setState("ask"); else { setState("in"); sound.success(); }
  };
  const back = async () => { setState("busy"); const ok = await Promise.all(did.map((b) => patch(b.id, b.was && new Date(b.was).toISOString()))); notifyDataChanged("tasks"); if (ok.every(Boolean)) setState("back"); else { setErr("Some of them did not go back. Try again."); setState("in"); } };

  return (
    <article className="ak-card ak-plan">
      <header><h3>{plan.tomorrow ? "Tomorrow, planned" : "Your day, planned"}</h3><span>{plan.by === "ai" ? "" : "late and important first"}</span></header>
      {plan.why && <p>{plan.why}</p>}
      {rows.length ? (
        <ol>
          {rows.map((r, i) => (
            <li key={r.id || `b${i}`} className={r.id ? "new" : ""}>
              <time>{clock.format(new Date(r.at))}</time>
              <span>{"title" in r ? r.title : r.text}{"due" in r && r.due && r.due < plan.day && <small title={`Due ${date.format(new Date(`${r.due}T12:00:00Z`))}`}>late</small>}</span>
              <em>{long(r.minutes)}</em>
              {r.id && state === "ask" && !old ? <button onClick={() => { setOut([...out, r.id]); sound.tick(); }} aria-label={`Leave out ${"title" in r ? r.title : ""}`} title="Leave it out"><X aria-hidden /></button> : <i />}
            </li>
          ))}
        </ol>
      ) : <p className="ak-wait">Nothing loose to place. Every open task has its time, or there are none.</p>}
      {plan.left.length > 0 && <p className="ak-wait">{plan.left.length} more didn&apos;t fit: {plan.left.slice(0, 3).map((l) => l.title).join(", ")}{plan.left.length > 3 ? " and others" : ""}.</p>}
      {err && <p className="k-err" role="alert">{err}</p>}
      {blocks.length > 0 && (
        <footer>
          {state === "in" ? <><span role="status">{did.length} {did.length === 1 ? "task has" : "tasks have"} a time.</span><button className="ak-do" onClick={() => void back()}>Put them back</button>{onDone && <button className="ak-do go" onClick={onDone}>Done</button>}</>
            : state === "back" ? <span role="status">Put back as they were.</span>
            : old ? <span>This plan was for {plan.day === tzDay(new Date()) ? "earlier today" : "another day"}. Ask for a new one.</span>
            : <><button className="ak-do go" onClick={() => void accept()} disabled={state === "busy"}>{state === "busy" ? "Saving" : `Put ${blocks.length} in my day`}</button>{onDone && <button className="ak-do" onClick={onDone}>Not now</button>}</>}
        </footer>
      )}
      {!blocks.length && onDone && <footer><button className="ak-do" onClick={onDone}>Close</button></footer>}
    </article>
  );
}
