"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, Copy, History, Pencil, Play, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Lines } from "@/components/skeleton";
import { IDEAS, keyOf, sayStep, sayTrigger, stepsOf, type Idea, type Recipe, type Step, type Trigger, type Workflow } from "@/core/automation/recipe";
import type { Link as App } from "@/core/connect/apps";
import type { ClockVerdict } from "@/core/ops/heartbeat";
import { fromUtc, toUtc } from "@/lib/clock";
import { TZ } from "@/lib/config";
import { readJson } from "@/lib/share";
import { sound } from "@/lib/sound";
import { Apps } from "./apps";
import { Builder } from "./builder";
import { call } from "./call";
import { APP_ICON, STEP_ICON, WHEN_ICON } from "./icons";
import "@/components/kit.css";
import "@/components/page.css";
import "./automations.css";

interface Made { kind: string; id?: string; label: string; href: string }
export interface AutomationItem {
  id: string; name: string; trigger: Trigger; workflow: Workflow; enabled: boolean; lastRunAt: string | null;
  /** Its own address, for one that waits to be called. */
  hook: string | null;
  last: { status: "running" | "done" | "failed"; at: string; report?: string; error?: string; artifacts?: Made[]; got?: string[] } | null;
}
interface Run { id: string; status: "running" | "done" | "failed"; startedAt: string; report: string | null; error: string | null; artifacts?: Made[] }
export interface Props { automations: AutomationItem[]; links: App[]; services: string[]; clock: ClockVerdict; runs24h: number; failed24h: number; broken?: boolean }

export const local = (utc: string) => fromUtc(utc, TZ);
const stamp = (iso: string) => new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).toLocaleString("en-GB", { timeZone: TZ, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const n = (x: number, one: string) => `${x} ${one}${x === 1 ? "" : "s"}`;
/** What sets it off and what it does, as a line of things joined up. */
export function Flow({ trigger, steps, links }: { trigger: Trigger; steps: Step[]; links: App[] }) {
  const When = WHEN_ICON[keyOf(trigger)], of = (id?: string) => links.find((l) => l.id === id);
  return (
    <ol className="au-flow">
      <li className="when"><When aria-hidden />{sayTrigger(trigger, local)}</li>
      {steps.map((s, i) => { const app = s.do === "send" ? of(s.to) : undefined, Icon = app ? APP_ICON[app.app] : STEP_ICON[s.do]; return <li key={i} className={s.do === "send" && !app ? "gone" : undefined}><Icon aria-hidden />{sayStep(s, (id) => of(id)?.name)}</li>; })}
    </ol>
  );
}

function Artifacts({ items }: { items?: Made[] }) {
  if (!items?.length) return null;
  return <span className="au-made">{items.map((a, i) => <Link key={`${a.href}-${i}`} href={a.href}>{a.label}<ArrowUpRight aria-hidden /></Link>)}</span>;
}

export function CopyBox({ text, label }: { text: string; label: string }) {
  const [did, setDid] = useState(false);
  return <span className="au-copy"><input readOnly value={text} aria-label={label} onFocus={(e) => e.currentTarget.select()} /><button type="button" className="act" onClick={() => void navigator.clipboard?.writeText(text).then(() => { sound.blip(); setDid(true); setTimeout(() => setDid(false), 1800); })}>{did ? <Check aria-hidden /> : <Copy aria-hidden />}{did ? "Copied" : "Copy"}</button></span>;
}

export function AutomationsView({ automations, links, services, clock, runs24h, failed24h, broken }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"runs" | "apps">("runs"), [open, setOpen] = useState<{ id?: string; recipe: Recipe; missing?: boolean } | null>(null);
  const [said, setSaid] = useState(""), [thinking, setThinking] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    const read = () => { const q = new URLSearchParams(location.search), want = automations.find((a) => a.id === q.get("open")); setTab(q.get("see") === "apps" ? "apps" : "runs"); if (want) setOpen({ id: want.id, recipe: { name: want.name, trigger: want.trigger, steps: stepsOf(want.workflow) } }); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the address is read when the page opens and when it changes
  }, []);
  const see = (t: "runs" | "apps") => { sound.tick(); setTab(t); history.pushState(null, "", t === "apps" ? "/automations?see=apps" : "/automations"); };
  const edit = (recipe: Recipe, id?: string, missing?: boolean) => { setNote(null); setTab("runs"); setOpen({ recipe, id, missing }); if (location.search) history.replaceState(null, "", "/automations"); };

  const ready = links.filter((l) => l.ready), on = automations.filter((a) => a.enabled);
  const fromIdea = (i: Idea) => edit({ name: i.name, trigger: i.trigger.type === "daily" && i.at ? { ...i.trigger, time: toUtc(i.at, TZ) } : i.trigger, steps: i.steps.map(({ app, ...s }) => ({ ...s, ...(app && ready[0] ? { to: ready[0].id } : {}) })) }, undefined, !ready.length && i.steps.some((s) => s.app));
  const draft = async (e: FormEvent) => {
    e.preventDefault();
    if (said.trim().length < 4 || thinking) return;
    setThinking(true); setNote(null);
    const r = await call("/api/automation/draft", "POST", { said });
    setThinking(false);
    if (r.ok) { sound.tick(); edit(r.data as Recipe, undefined, r.missing); } else setNote(r.error ?? null);
  };
  const spare = IDEAS.filter((i) => !automations.some((a) => a.name === i.name));
  const timed = on.some((a) => a.trigger.type === "daily" || a.trigger.type === "condition");
  const sayAll = broken ? "Your automations did not load. Reload to try again." : !automations.length ? "Nothing runs by itself yet." : `${on.length} of ${automations.length} on. ${runs24h ? `${n(runs24h, "run")} in the last day${failed24h ? `, ${failed24h} failed` : ""}.` : "Nothing ran in the last day."}`;

  return (
    <div className="k-page au">
      <header className="au-top"><div><h1>Automations</h1><p>{tab === "apps" ? (ready.length ? `${n(ready.length, "place")} SAGE can send to.` : "SAGE isn't connected to anything yet.") : sayAll}</p></div>
        <nav aria-label="Parts of this page"><button type="button" aria-current={tab === "runs" ? "page" : undefined} onClick={() => see("runs")}>Automations</button><button type="button" aria-current={tab === "apps" ? "page" : undefined} onClick={() => see("apps")}>Apps<i>{ready.length || ""}</i></button></nav>
      </header>

      {tab === "apps" ? <Apps links={links} services={services} waitFor={() => edit({ name: "", trigger: { type: "hook", n: 1 }, steps: [{ do: "task", text: "{title}" }] })} /> : <>
        {open ? <Builder key={open.id ?? open.recipe.name} {...open} links={links} hook={automations.find((a) => a.id === open.id)?.hook ?? null} got={automations.find((a) => a.id === open.id)?.last?.got} toApps={() => see("apps")} close={() => { setOpen(null); if (location.search) history.replaceState(null, "", "/automations"); }} />
          : <section className="au-say">
            <form onSubmit={draft}><label htmlFor="au-said">Say what should happen, and when</label>
              <div><input id="au-said" value={said} onChange={(e) => setSaid(e.target.value)} placeholder={ready.length ? `Weekdays at 8, send my day to ${ready[0].name === "Email me" ? "my email" : ready[0].name}` : "Every Sunday at 6, write a plan for my week"} maxLength={600} autoComplete="off" />
                <button className="act go" disabled={thinking || said.trim().length < 4}>{thinking ? <i className="spin-b" /> : <Sparkles aria-hidden />}{thinking ? "Writing it" : "Write it"}</button>
                <button type="button" className="act" onClick={() => edit({ name: "", trigger: { type: "daily", time: toUtc("08:00", TZ) }, steps: [{ do: "do", text: "" }] })}><Plus aria-hidden />By hand</button></div>
            </form>
            <p role="status">{note ? <span className="bad">{note}</span> : thinking ? "SAGE is working out the steps." : "You see it before it is switched on."}</p>
          </section>}

        {timed && clock !== "running" && <section className="au-clock"><p>{clock === "app-only" ? "Timed ones run while SAGE is open somewhere, and twice a day when it isn't." : "Timed ones only run around 08:30 and 21:00 right now, because the minute clock is off."} Ones set off by something in SAGE, or by another app, run straight away.</p><Link className="act" href="/pulse">Set up the clock</Link></section>}

        {automations.length > 0 && <section className="au-list"><h2 className="sr-only">Yours</h2>{automations.map((a) => <Row key={a.id} a={a} links={links} edit={() => edit({ name: a.name, trigger: a.trigger, steps: stepsOf(a.workflow) }, a.id)} refresh={() => router.refresh()} />)}</section>}

        {spare.length > 0 && <section><div className="k-h"><h2>Ready to switch on</h2><span>Open one, change what you like</span></div>
          <ul className="au-ideas">{spare.map((i) => { const Icon = WHEN_ICON[keyOf(i.trigger)]; return <li key={i.name}><button type="button" onClick={() => fromIdea(i)}><Icon aria-hidden /><b>{i.name}</b><span>{i.why}</span><small>{i.trigger.type === "daily" ? sayTrigger({ ...i.trigger, time: i.at! }) : sayTrigger(i.trigger)}{i.steps.some((s) => s.app) ? ", sends to an app" : ""}</small></button></li>; })}</ul>
        </section>}
      </>}
    </div>
  );
}

function Row({ a, links, edit, refresh }: { a: AutomationItem; links: App[]; edit: () => void; refresh: () => void }) {
  const [busy, setBusy] = useState(false), [open, setOpen] = useState(false), [runs, setRuns] = useState<Run[] | "loading" | "failed">("loading"), [now, setNow] = useState<{ ok: boolean; text: string } | null>(null), [on, setOn] = useState(a.enabled);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  useEffect(() => setOn(a.enabled), [a.enabled]);
  const waits = a.trigger.type === "event" || a.trigger.type === "hook";
  const load = () => readJson(`/api/automation/${a.id}/runs`).then((j) => setRuns(j?.ok ? (j.data as Run[]) : "failed")).catch(() => setRuns("failed"));
  const flip = async () => { const to = !on; setOn(to); if (to) sound.blip(); else sound.tick(); const r = await call(`/api/automation/${a.id}`, "PATCH", { enabled: to }); if (!r.ok) { setOn(!to); setNow({ ok: false, text: r.error ?? "That did not save." }); } refresh(); };
  const run = async () => { setBusy(true); setNow(null); const r = await call(`/api/automation/${a.id}`, "POST"); setBusy(false); setNow({ ok: r.ok, text: r.ok ? (r.data as { report: string }).report || "Done." : r.error ?? "It failed." }); if (open) void load(); refresh(); };
  const drop = async () => { if (!confirm(`Delete "${a.name}"? Its past runs go with it.`)) return; const r = await call(`/api/automation/${a.id}`, "DELETE"); if (!r.ok) setNow({ ok: false, text: r.error ?? "That did not work." }); refresh(); };
  const renew = async () => { if (!confirm("Make a new address? Anything using the old one stops working.")) return; await call(`/api/automation/${a.id}`, "PATCH", { renew: true }); refresh(); };
  const last = now ? { bad: !now.ok, text: now.text, at: "Just now" } : a.last ? { bad: a.last.status === "failed", text: a.last.error ?? a.last.report ?? "Running", at: stamp(a.last.at) } : null;
  return (
    <article className="au-row" data-off={on ? undefined : ""}>
      <button type="button" className="au-sw" role="switch" aria-checked={on} onClick={() => void flip()} aria-label={a.name}><i /></button>
      <div className="au-main">
        <h3>{a.name}</h3>
        <Flow trigger={a.trigger} steps={stepsOf(a.workflow)} links={links} />
        {a.trigger.type === "hook" && (a.hook ? <div className="au-hook"><CopyBox text={`${origin}${a.hook}`} label={`Address for ${a.name}`} /><button type="button" className="act icon" onClick={() => void renew()} aria-label="Make a new address" title="Make a new address"><RefreshCw aria-hidden /></button></div> : <p className="bad">Set KEY_SECRET in the environment and this gets an address other apps can call.</p>)}
        {last && !open && <p className={last.bad ? "au-last bad" : "au-last"} aria-live="polite"><time>{last.at}</time><span>{last.text}</span>{!now && <Artifacts items={a.last?.artifacts} />}</p>}
        {open && <ol className="au-runs">{runs === "loading" ? <li><Lines label="Reading the past runs" /></li> : runs === "failed" ? <li className="bad">The past runs did not load.</li> : !runs.length ? <li>It has not run yet.</li> : runs.map((r) => <li key={r.id} className={r.status === "failed" ? "bad" : undefined}><time>{stamp(r.startedAt)}</time><span>{r.error ?? r.report ?? "Still going"}</span><Artifacts items={r.artifacts} /></li>)}</ol>}
      </div>
      <div className="au-acts">
        <button type="button" className="act" onClick={() => void run()} disabled={busy} title={waits ? "Runs it with a made-up example" : "Runs it now"}>{busy ? <i className="spin-b" /> : <Play aria-hidden />}{busy ? "Running" : waits ? "Try it" : "Run now"}</button>
        <button type="button" className={`act icon${open ? " on" : ""}`} onClick={() => { setOpen(!open); if (!open) void load(); }} aria-expanded={open} aria-label={`Past runs of ${a.name}`} title="Past runs"><History aria-hidden /></button>
        <button type="button" className="act icon" onClick={edit} aria-label={`Change ${a.name}`} title="Change"><Pencil aria-hidden /></button>
        <button type="button" className="act icon" onClick={() => void drop()} aria-label={`Delete ${a.name}`} title="Delete"><Trash2 aria-hidden /></button>
      </div>
    </article>
  );
}
