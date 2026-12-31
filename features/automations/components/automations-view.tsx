"use client";

import { Lines } from "@/components/skeleton";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Check, History, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { TZ } from "@/lib/config";
import { fromUtc, toUtc } from "@/lib/clock";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";
import "../automations.css";

export type WhenKind = "task_overdue" | "aqi_above" | "crypto_move" | "low_steps" | "unread_email";

export interface Trigger { type: string; time?: string; when?: WhenKind; threshold?: number }

export interface AutomationItem {
  id: string;
  name: string;
  trigger: Trigger;
  workflow: { directive: string };
  enabled: boolean;
  lastRunAt: string | null;
  lastReport?: string | null;
  /** What the last run actually produced — the note, the task — so the
   *  report is not the only trace of the work. */
  lastArtifacts?: { kind: "note" | "task" | "reminder"; id?: string; label: string; href: string }[];
  lastStatus?: "running" | "done" | "failed" | null;
}

export interface FleetHealth { total: number; enabled: number; runs24h: number; failed24h: number }

interface Run {
  id: string;
  status: "running" | "done" | "failed";
  startedAt: string;
  endedAt: string | null;
  report: string | null;
  error: string | null;
  artifacts?: { kind: "note" | "task" | "reminder"; id?: string; label: string; href: string }[];
}

type When = "daily" | WhenKind;
const WHEN: Record<When, { ask: string; says: (n?: number) => string; unit?: string }> = {
  daily: { ask: "Every day at", says: () => "Every day" },
  task_overdue: { ask: "A task goes overdue", says: () => "When a task goes overdue" },
  aqi_above: { ask: "Air quality index rises above", says: (n) => `When the air quality index passes ${n}`, unit: "AQI" },
  crypto_move: { ask: "A coin moves more than", says: (n) => `When a coin moves more than ${n}%`, unit: "%" },
  low_steps: { ask: "My steps fall below", says: (n) => `When my steps fall below ${n?.toLocaleString("en-IN")}`, unit: "steps" },
  unread_email: { ask: "A new email arrives", says: () => "When a new email arrives" },
};
const DEFAULT_TIME = "08:30";

/** Stored in UTC, which is what the runner compares against. Shown in the time where they live. */
function triggerLabel(t: Trigger): string {
  if (t.type === "condition" && t.when) return WHEN[t.when]?.says(t.threshold) ?? t.when;
  return t.time ? `Every day at ${fromUtc(t.time, TZ)}` : "Every day";
}

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: TZ, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const PRESETS: { name: string; when: When; time?: string; threshold?: number; directive: string }[] = [
  {
    name: "Morning briefing note", when: "daily", time: DEFAULT_TIME,
    directive:
      "Review my open tasks, pending reminders, calendar and unread email. Write a short 'Daily Briefing' note in my workspace summarizing what matters today and any suggested priorities.",
  },
  {
    name: "Inbox triage", when: "daily", time: DEFAULT_TIME,
    directive:
      "Check my unread emails. For any that clearly require an action from me, create a task with a sensible title. Report what you created.",
  },
  {
    name: "Daily tech digest", when: "daily", time: DEFAULT_TIME,
    directive:
      "Search the web for the most significant AI and software engineering news from the past day. Save a short digest note titled with today's date.",
  },
  {
    name: "Overdue rescue", when: "task_overdue",
    directive:
      "Look at the task that just went overdue. If it is still worth doing, move it to a realistic day this week. If it is not, say why in one sentence. Report what you did.",
  },
];

export function AutomationsView({ automations, health }: { automations: AutomationItem[]; health: FleetHealth }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [time, setTime] = useState(DEFAULT_TIME);
  const [directive, setDirective] = useState("");
  const [when, setWhen] = useState<When>("daily");
  const [threshold, setThreshold] = useState(150);
  const [busy, setBusy] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, string>>({});

  const [note, setNote] = useState<string | null>(null);

  const send = async (url: string, method: string, body?: unknown): Promise<boolean> => {
    setNote(null);
    const j = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json()).catch(() => null);
    if (!j?.ok) setNote(j?.error ?? "That did not save. Try it again.");
    router.refresh();
    return Boolean(j?.ok);
  };

  // Run history, fetched only when a trail is opened — twenty runs per
  // automation is a lot to load for a page you may only be glancing at.
  const [openRuns, setOpenRuns] = useState<string | null>(null);
  const [runs, setRuns] = useState<Record<string, Run[] | "loading">>({});

  // Inline edit of an existing directive.
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; directive: string; time: string }>({ name: "", directive: "", time: DEFAULT_TIME });
  const [saving, setSaving] = useState(false);

  const showRuns = async (id: string) => {
    if (openRuns === id) { setOpenRuns(null); return; }
    setOpenRuns(id);
    if (runs[id] && runs[id] !== "loading") return; // already have the trail
    setRuns((r) => ({ ...r, [id]: "loading" }));
    const j = await readJson(`/api/automation/${id}/runs`).catch(() => null);
    setRuns((r) => ({ ...r, [id]: j?.ok ? (j.data as Run[]) : [] }));
  };

  const startEdit = (a: AutomationItem) => {
    setEditId(a.id);
    setDraft({ name: a.name, directive: a.workflow.directive, time: a.trigger.time ? fromUtc(a.trigger.time, TZ) : DEFAULT_TIME });
  };

  const saveEdit = async (a: AutomationItem) => {
    if (!draft.name.trim() || !draft.directive.trim() || saving) return;
    setSaving(true);
    // Only the time is editable for a daily trigger; changing the *kind* of
    // trigger is a different automation, so that stays a create.
    const body: Record<string, unknown> = { name: draft.name.trim(), directive: draft.directive.trim() };
    if (a.trigger.type !== "condition") body.trigger = { type: "daily", time: toUtc(draft.time, TZ) };
    const ok = await send(`/api/automation/${a.id}`, "PATCH", body);
    setSaving(false);
    if (ok) setEditId(null);
  };

  const create = async () => {
    if (!name.trim() || !directive.trim() || busy) return;
    setBusy(true);
    const trigger = when === "daily"
      ? { type: "daily" as const, time: toUtc(time, TZ) }
      : { type: "condition" as const, when, ...(WHEN[when].unit ? { threshold } : {}) };
    const ok = await send("/api/automation", "POST", { name: name.trim(), directive: directive.trim(), trigger });
    setBusy(false);
    if (ok) { setShowForm(false); setName(""); setDirective(""); }
  };

  const toggle = (a: AutomationItem) => void send(`/api/automation/${a.id}`, "PATCH", { enabled: !a.enabled });
  const remove = (a: AutomationItem) => {
    if (!window.confirm(`Delete "${a.name}"? Its run history goes with it.`)) return;
    void send(`/api/automation/${a.id}`, "DELETE");
  };

  const runNow = async (id: string) => {
    setRunningId(id);
    const j = await fetch(`/api/automation/${id}`, { method: "POST" }).then((r) => r.json()).catch(() => null);
    setReports((r) => ({ ...r, [id]: j?.ok ? j.data.report : `It failed: ${j?.error ?? "no answer from the server"}` }));
    setRunningId(null);
    router.refresh();
  };

  const start = (p: (typeof PRESETS)[number]) => {
    setName(p.name); setWhen(p.when); setTime(p.time ?? DEFAULT_TIME); if (p.threshold) setThreshold(p.threshold);
    setDirective(p.directive); setShowForm(true);
  };
  const spare = PRESETS.filter((p) => !automations.some((a) => a.name === p.name));

  return (
    <div className="pg au">
      <PageHead
        title={!health.total ? "Nothing runs by itself yet" : health.failed24h ? `${health.failed24h} failed in the last day` : `${health.enabled} of ${health.total} switched on`}
        facts={health.total ? [`${health.runs24h} run${health.runs24h === 1 ? "" : "s"} today`, health.failed24h > 0 && `${health.enabled} of ${health.total} switched on`] : ["Tell SAGE what to do and when, once."]}
      >
        <button onClick={() => setShowForm((v) => !v)} className={`act${showForm ? "" : " go"}`} aria-expanded={showForm}>{showForm ? <X aria-hidden /> : <Plus aria-hidden />} {showForm ? "Close" : "New automation"}</button>
      </PageHead>
      {note && <p className="au-err" role="alert">{note}</p>}

      {showForm && (
        <Box title="A new automation">
          <form className="au-form" onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <label><span>Name</span><input className="fld" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} /></label>
            <label><span>When</span>
              <span className="au-when">
                <select className="fld" value={when} onChange={(e) => setWhen(e.target.value as When)}>{(Object.keys(WHEN) as When[]).map((w) => <option key={w} value={w}>{WHEN[w].ask}</option>)}</select>
                {when === "daily" && <input className="fld" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time" />}
                {WHEN[when].unit && <><input className="fld" type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} aria-label={WHEN[when].ask} /><em>{WHEN[when].unit}</em></>}
              </span>
            </label>
            <label className="wide"><span>What SAGE does. It can use every tool it has.</span><textarea className="fld" rows={3} value={directive} onChange={(e) => setDirective(e.target.value)} placeholder="Check my unread email and draft replies to anything urgent." /></label>
            <button className="act go" disabled={busy || !name.trim() || !directive.trim()}>{busy ? <i className="spin-b" /> : <Check aria-hidden />} Switch it on</button>
          </form>
        </Box>
      )}

      <div className="au-list" hidden={!automations.length}>
        {automations.map((a) => {
          const trail = runs[a.id], open = openRuns === a.id, editing = editId === a.id;
          const report = reports[a.id] ?? a.lastReport;
          return (
            <section key={a.id} className={cn("pg-box au-item", !a.enabled && "off", a.lastStatus === "failed" && "bad")}>
              <header>
                <button className="au-sw" role="switch" aria-checked={a.enabled} onClick={() => toggle(a)} aria-label={`${a.name}, ${a.enabled ? "on" : "off"}`}><i /></button>
                <div>
                  <h2>{a.name}</h2>
                  <p>{triggerLabel(a.trigger)}. {a.lastStatus === "failed" ? "The last run failed" : a.lastRunAt ? "Last ran" : "Never run"}{a.lastRunAt ? ` ${stamp(a.lastRunAt)}` : ""}.</p>
                </div>
                <button className="act" onClick={() => void runNow(a.id)} disabled={runningId === a.id}>{runningId === a.id ? <i className="spin-b" /> : <Play aria-hidden />} {runningId === a.id ? "Running" : "Run"}</button>
                <button className={`act icon${open ? " on" : ""}`} onClick={() => void showRuns(a.id)} aria-expanded={open} aria-label="Past runs" title="Past runs"><History aria-hidden /></button>
                <button className={`act icon${editing ? " on" : ""}`} onClick={() => (editing ? setEditId(null) : startEdit(a))} aria-label={editing ? "Stop editing" : "Edit"} title="Edit">{editing ? <X aria-hidden /> : <Pencil aria-hidden />}</button>
                <button className="act icon" onClick={() => remove(a)} aria-label={`Delete ${a.name}`} title="Delete"><Trash2 aria-hidden /></button>
              </header>

              {editing ? (
                <form className="au-form" onSubmit={(e) => { e.preventDefault(); void saveEdit(a); }}>
                  <label><span>Name</span><input className="fld" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} /></label>
                  {a.trigger.type !== "condition" && <label><span>Every day at</span><input className="fld" type="time" value={draft.time} onChange={(e) => setDraft((d) => ({ ...d, time: e.target.value }))} /></label>}
                  <label className="wide"><span>What SAGE does</span><textarea className="fld" rows={3} value={draft.directive} onChange={(e) => setDraft((d) => ({ ...d, directive: e.target.value }))} /></label>
                  <button className="act go" disabled={saving || !draft.name.trim() || !draft.directive.trim()}>{saving ? <i className="spin-b" /> : <Check aria-hidden />} Save</button>
                </form>
              ) : <p className="au-does">{a.workflow.directive}</p>}

              {open ? (
                <ol className="au-runs">
                  {trail === "loading" && <li><Lines label="Reading the past runs" /></li>}
                  {Array.isArray(trail) && !trail.length && <li>It has not run yet.</li>}
                  {Array.isArray(trail) && trail.map((r) => (
                    <li key={r.id} className={r.status}>
                      <time>{stamp(r.startedAt)}</time>
                      <div><p>{r.error ?? r.report ?? (r.status === "running" ? "Still going" : "Nothing to report")}</p><Artifacts items={r.artifacts} /></div>
                    </li>
                  ))}
                </ol>
              ) : report ? (
                <ol className="au-runs"><li className={a.lastStatus ?? "done"}><time>Last report</time><div><p>{report}</p><Artifacts items={a.lastArtifacts} /></div></li></ol>
              ) : null}
            </section>
          );
        })}
      </div>

      {!showForm && spare.length > 0 && (
        <Box title={automations.length ? "Ready to switch on" : "Start with one of these"} n={`${spare.length} written already`}>
          <div className="au-ready">
            {spare.map((p) => (
              <button key={p.name} className="au-preset lock" onClick={() => start(p)}>
                <b>{p.name}</b><span>{p.directive}</span>
                <i>{p.when === "daily" ? `Every day at ${p.time}` : WHEN[p.when].says(p.threshold)}</i>
              </button>
            ))}
          </div>
        </Box>
      )}
      {!showForm && !automations.length && (
        <Standby sight="gyro" title="Nothing of yours yet" actions={<Link className="act" href="/pulse#jobs">See SAGE&apos;s own jobs</Link>}>
          Pick one above, change what it says and when, and it runs from then on.
        </Standby>
      )}
    </div>
  );
}

/** What a run left behind: the note or the task itself, not a sentence about it. */
function Artifacts({ items }: { items?: { kind: string; label: string; href: string }[] }) {
  if (!items?.length) return null;
  return <div className="au-made">{items.map((a, i) => <Link key={`${a.href}-${i}`} href={a.href}><ArrowUpRight aria-hidden /> {a.label} <em>{a.kind}</em></Link>)}</div>;
}
