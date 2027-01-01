"use client";

import { sayMix, type Mix } from "@/core/sound";
import { useSound } from "@/features/sound/use-sound";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Pause, Play, ArrowUpRight, Check, Loader2, Undo2, X } from "lucide-react";
import { Bar, Trend } from "@/components/kit";
import type { Chart } from "@/core/chart";
import { undoOf } from "@/core/ask";
import type { DayPlan } from "@/core/day/plan-read";
import type { Sketch } from "@/core/board/starts";
import { Drawing } from "@/features/board/drawing";
import { TZ, tzDay } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { ChartCard } from "./chart-card";
import { PictureCard } from "./picture-card";
import { PlanCard } from "./plan-card";
import "./ask.css";

/**
 * What a tool found, drawn.
 *
 * The figures are the tool's own and not the model's reading of them, so the
 * card is right even when the sentence above it is loose. A tool with no card
 * here is a line saying what was looked at.
 */

type Bag = Record<string, unknown>;
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const zone = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });
const dayFmt = zone({ day: "numeric", month: "short" }), whenFmt = zone({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const utc = (s: string) => new Date(/(?:Z|[+-]\d\d:?\d\d)$/.test(s) || s.length <= 10 ? s : `${s}Z`);
const when = (s: unknown) => { const d = typeof s === "string" ? utc(s) : null; return d && Number.isFinite(d.getTime()) ? whenFmt.format(d) : ""; };
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function Card({ title, href, note, children }: { title: string; href?: string; note?: ReactNode; children: ReactNode }) {
  return <article className="ak-card"><header><h3>{title}</h3>{note && <span>{note}</span>}{href && <Link href={href} aria-label={`Open ${title}`}><ArrowUpRight aria-hidden /></Link>}</header>{children}</article>;
}
/** Bars against the longest of them, or against a limit where there is one. */
function Rows({ rows }: { rows: { name: string; v: string; of: number; bad?: boolean; note?: string }[] }) {
  return <ul className="ak-rows">{rows.map((r) => <li key={r.name} className={r.bad ? "bad" : ""}><span>{r.name}</span><b>{r.v}</b><Bar of={r.of} />{r.note && <small>{r.note}</small>}</li>)}</ul>;
}
const Figures = ({ of }: { of: { k: string; v: string; dn?: boolean; up?: boolean }[] }) => <dl className="ak-figs">{of.map((f) => <div key={f.k}><dt>{f.k}</dt><dd className={f.dn ? "dn" : f.up ? "up" : ""}>{f.v}</dd></div>)}</dl>;

interface Task { id?: string; title: string; dueAt: string | null; priority: number }
function Tasks({ tasks }: { tasks: Task[] }) {
  const [done, setDone] = useState<Record<string, boolean>>({}), [err, setErr] = useState(""), [all, setAll] = useState(false), today = tzDay(new Date());
  const flip = async (t: Task) => {
    const to = !done[t.id!];
    setDone((d) => ({ ...d, [t.id!]: to })); setErr(""); sound.tick();
    const r = await fetch(`/api/task/${t.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: to ? "done" : "todo" }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) notifyDataChanged("tasks"); else { setDone((d) => ({ ...d, [t.id!]: !to })); setErr(`"${t.title}" was not saved. Try again.`); }
  };
  if (!tasks.length) return null;
  return (
    <Card title={count(tasks.length, "open task")} href="/workspace">
      <ul className="ak-tasks">
        {tasks.slice(0, all ? 40 : 7).map((t, i) => {
          const due = t.dueAt ? tzDay(utc(t.dueAt)) : null, late = !!due && due < today;
          return (
            <li key={t.id ?? i} className={done[t.id ?? ""] ? "done" : ""}>
              {t.id ? <button onClick={() => void flip(t)} aria-pressed={!!done[t.id]} aria-label={`${t.title}, ${done[t.id] ? "done" : "not done"}`}><i><Check aria-hidden /></i></button> : <i />}
              <span>{t.title}</span>{due && <small className={late ? "dn" : ""}>{late ? "late, " : ""}{due === today ? "today" : dayFmt.format(utc(t.dueAt!))}</small>}
            </li>
          );
        })}
      </ul>
      {tasks.length > 7 && <button className="ak-more" onClick={() => setAll(!all)}>{all ? "Fewer" : `${tasks.length - 7} more`}</button>}
      {err && <p className="k-err" role="alert">{err}</p>}
    </Card>
  );
}

/** Something it made, with the way to unmake it beside it. */
function Made({ tool, output, input }: { tool: string; output: Bag; input: Bag }) {
  const [state, setState] = useState<"" | "busy" | "gone" | "failed">(""), undo = undoOf(tool, output);
  const said: Record<string, [string, string]> = {
    create_task: [String(output.title ?? input.title ?? "Task"), input.dueAt ? `task, ${when(input.dueAt)}` : "task"],
    create_note: [String(input.title ?? "Note"), "note"],
    create_reminder: [String(output.text ?? input.text ?? "Reminder"), `reminder, ${when(output.remindAt ?? input.remindAt)}`],
    log_expense: [`${rupees(Number(input.amount))}, ${String(input.merchant ?? "")}`, (() => { const b = output.budget as { category?: string; remaining?: number } | undefined; return b?.category && typeof b.remaining === "number" ? `${b.category}, ${b.remaining < 0 ? `${rupees(-b.remaining)} over` : `${rupees(b.remaining)} left this month`}` : String(input.category ?? "spent"); })()],
    log_income: [`${rupees(Number(input.amount))}, ${String(input.from ?? "")}`, typeof output.balanceNow === "number" ? `in, ${rupees(output.balanceNow)} now` : "came in"],
    set_balance: [String(output.said ?? "Balance written down"), typeof output.notWrittenDown === "number" ? `${rupees(output.notWrittenDown)} was never logged` : "balance"],
    log_water: [`${Number(output.ml) || 0} ml of water`, `${(Number(output.todayMl) || 0) / 1000} of ${(Number(output.goalMl) || 0) / 1000} l today`],
    make_routine: [String(output.name ?? "Routine"), String(output.lifts ?? "routine")],
    log_food: [String(output.logged ?? "Food"), `${Number(output.kcal) || 0} kcal, ${Math.round(Number(output.protein) || 0)} g protein`],
    make_automation: [String(output.name ?? "Automation"), `${String(output.when ?? "")}, then ${(Array.isArray(output.then) ? output.then : []).join(", then ").toLowerCase()}. Switched off until you say so`],
    log_workout: [cap(String(input.type ?? "Workout")), `${input.minutes} minutes`],
    complete_task: [String(output.completed ?? "Task"), "done"],
  };
  const [what, kind] = said[tool] ?? ["Saved", ""];
  const back = async () => {
    setState("busy");
    const r = await fetch(undo!.url, { method: "DELETE" }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setState("gone"); sound.tick(); notifyDataChanged(undo!.scope); } else setState("failed");
  };
  return (
    <p className={`ak-made${state === "gone" ? " gone" : ""}`} role="status">
      <i>{state === "gone" ? <X aria-hidden /> : <Check aria-hidden />}</i><b>{what}</b><span>{state === "gone" ? "taken back" : state === "failed" ? "still there, try again" : kind}</span>
      {undo && state !== "gone" && <button onClick={() => void back()} disabled={state === "busy"}><Undo2 aria-hidden /> Undo</button>}
    </p>
  );
}

function Money({ o }: { o: Bag }) {
  const has = typeof o.balance === "number", days = Number(o.daysItLasts), came = Number(o.cameInThisMonth) || 0, went = Number(o.spentThisMonth) || 0, most = Math.max(came, went, 1);
  return (
    <Card title={has ? `${rupees(Number(o.balance))} in hand` : "No balance yet"} note={has && days ? `lasts ${days > 730 ? "over 2 years" : count(days, "day")}` : undefined} href="/budget">
      <Rows rows={[{ name: "Came in this month", v: rupees(came), of: came / most, note: "" }, { name: "Spent this month", v: rupees(went), of: went / most, note: typeof o.burnPerDay === "number" ? `${rupees(o.burnPerDay)} a day` : "", bad: went > came }]} />
      <ul className="ak-list">{list<{ name: string; now: number }>(o.accounts).map((a) => <li key={a.name}><span>{a.name}</span><b>{rupees(a.now)}</b></li>)}</ul>
    </Card>
  );
}

function Budget({ o }: { o: Bag }) {
  const lines = list<{ category: string; spent: number; limit: number; state: string }>(o.lines).filter((l) => l.spent > 0).sort((a, b) => b.spent / (b.limit || 1) - a.spent / (a.limit || 1)).slice(0, 8);
  const left = Number(o.leftToSpend);
  return (
    <Card title={`${rupees(Number(o.spent))} spent`} note={`day ${String(o.dayOfMonth)}`} href="/budget">
      <p className="ak-say">{left < 0 ? `${rupees(-left)} over the month's plan.` : `${rupees(left)} left of ${rupees(Number(o.planned))}.`}</p>
      {lines.length > 0 && <Rows rows={lines.map((l) => ({ name: cap(l.category), v: rupees(l.spent), of: l.limit ? l.spent / l.limit : 1, bad: l.limit > 0 && l.spent > l.limit, note: l.limit ? l.spent > l.limit ? `${rupees(l.spent - l.limit)} over` : `of ${rupees(l.limit)}` : "no limit set" }))} />}
    </Card>
  );
}
function Spending({ o }: { o: Bag }) {
  const by = Object.entries((o.byCategory ?? {}) as Record<string, number>).slice(0, 7), most = by[0]?.[1] ?? 0;
  if (!most) return null;
  return (
    <Card title={`${rupees(Number(o.total))} in ${String(o.days)} days`} note={count(Number(o.count), "payment")} href="/budget">
      <Rows rows={by.map(([k, v]) => ({ name: cap(k), v: rupees(v), of: v / most, note: `${Math.round((v / Number(o.total)) * 100)}%` }))} />
      <ul className="ak-list">{list<{ merchant: string; amount: number; on: string }>(o.largest).slice(0, 3).map((l, i) => <li key={i}><span>{l.merchant}</span><small>{dayFmt.format(utc(l.on))}</small><b>{rupees(l.amount)}</b></li>)}</ul>
    </Card>
  );
}
function Health({ o }: { o: Bag }) {
  const l = (o.latest ?? {}) as Record<string, number | string | null>, a = (o.average7 ?? {}) as Record<string, number | null>, w = list<{ kind: string; minutes: number | null; day: string }>(o.workouts);
  const hm = (n: number) => `${Math.floor(n)}h ${String(Math.round((n % 1) * 60) % 60).padStart(2, "0")}m`;
  const figs = [
    a.steps ? { k: "Steps a day", v: Math.round(a.steps).toLocaleString("en-IN") } : null, a.sleepHours ? { k: "Sleep a night", v: hm(a.sleepHours) } : null,
    a.waterMl ? { k: "Water a day", v: `${(a.waterMl / 1000).toFixed(1)} L` } : null, l.weightKg ? { k: "Weight", v: `${l.weightKg} kg` } : null, l.restingHr ? { k: "Resting pulse", v: String(l.restingHr) } : null,
  ].filter((f) => f !== null);
  if (!figs.length && !w.length) return null;
  return <Card title="The last 7 days" href="/health"><Figures of={figs} />{w.length > 0 && <ul className="ak-list">{w.slice(0, 4).map((x, i) => <li key={i}><span>{x.kind}</span><small>{dayFmt.format(utc(x.day))}</small><b>{x.minutes ? `${x.minutes} min` : ""}</b></li>)}</ul>}</Card>;
}
function HabitRows({ o }: { o: Bag }) {
  const h = list<{ name: string; today: boolean; streak: string; thisWeek: string; atRisk: boolean }>(o.habits);
  if (!h.length) return null;
  return <Card title={`${h.filter((x) => x.today).length} of ${h.length} done today`} href="/habits"><ul className="ak-list">{h.map((x) => <li key={x.name} className={x.today ? "on" : ""}><i>{x.today && <Check aria-hidden />}</i><span>{x.name}</span><small>{x.atRisk ? "today matters" : x.thisWeek}</small><b>{x.streak}</b></li>)}</ul></Card>;
}
function Assets({ o }: { o: Bag }) {
  const due = list<{ name: string; what: string; when: string; missed: boolean }>(o.coming_up).slice(0, 4), things = [...list<{ name: string; worth: number }>(o.things)].sort((a, b) => Math.abs(b.worth) - Math.abs(a.worth)).slice(0, 5);
  if (!things.length) return null;
  return (
    <Card title={`${rupees(Number(o.net))} net`} href="/assets">
      <Figures of={[{ k: "Owned", v: rupees(Number(o.owned)) }, { k: "Owed", v: rupees(Number(o.owed)) }, { k: "Leaves each month", v: rupees(Number(o.leaves_each_month)) }]} />
      <ul className="ak-list">{(due.length ? due.map((d) => ({ a: d.name, b: d.what, c: d.when, bad: d.missed })) : things.map((t) => ({ a: t.name, b: "", c: rupees(t.worth), bad: false }))).map((x, i) => <li key={i}><span>{x.a}</span><small>{x.b}</small><b className={x.bad ? "dn" : ""}>{x.c}</b></li>)}</ul>
    </Card>
  );
}
function Holdings({ o }: { o: Bag }) {
  const h = list<{ symbol: string; worth: number | null; gainPct: number | null }>(o.holdings), gain = Number(o.gain);
  if (!h.length) return null;
  return (
    <Card title={rupees(Number(o.worth))} note={<em className={gain < 0 ? "dn" : "up"}>{gain < 0 ? "−" : "+"}{rupees(Math.abs(gain))}</em>} href="/portfolio">
      <ul className="ak-list">{h.slice(0, 8).map((x) => <li key={x.symbol}><span>{x.symbol}</span><small className={(x.gainPct ?? 0) < 0 ? "dn" : "up"}>{x.gainPct === null ? "" : `${x.gainPct > 0 ? "+" : ""}${x.gainPct}%`}</small><b>{x.worth === null ? "no price" : rupees(x.worth)}</b></li>)}</ul>
    </Card>
  );
}

interface Move { symbol: string; changePct: number; close: number }
const pct = (n: number, d = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}%`;
function Market({ o }: { o: Bag }) {
  const b = o.breadth as { up: number; down: number; flat: number; total: number; date: string | null } | null;
  if (o.company) { const c = o.company as { symbol?: string }; return c.symbol ? <Company symbol={c.symbol} /> : null; }
  if (!b) return null;
  const side = (t: string, m: Move[]) => <div><h4>{t}</h4><ul className="ak-list">{m.slice(0, 4).map((x) => <li key={x.symbol}><Link href={`/crowler?s=${encodeURIComponent(x.symbol)}`}>{x.symbol}</Link><b className={x.changePct < 0 ? "dn" : "up"}>{pct(x.changePct)}</b></li>)}</ul></div>;
  return (
    <Card title={`${Math.round((b.up / Math.max(1, b.total)) * 100)}% of the NSE rose`} note={b.date ? dayFmt.format(utc(b.date)) : ""} href="/crowler">
      <span className="ak-tilt" role="img" aria-label={`${b.up} up, ${b.flat} flat, ${b.down} down`}><i className="up" style={{ flexGrow: b.up }} /><i style={{ flexGrow: b.flat }} /><i className="dn" style={{ flexGrow: b.down }} /></span>
      <div className="ak-two">{side("Rose most", list<Move>(o.rose))}{side("Fell most", list<Move>(o.fell))}</div>
    </Card>
  );
}
interface File { name: string; candles: { t: number; c: number }[]; read: { price: number } }
/** The year of prices is asked for by the card, so an answer opened next month draws the prices of next month. */
function Company({ symbol }: { symbol: string }) {
  const f = useFeed<File>(`/api/company?symbol=${encodeURIComponent(symbol)}`), c = f.data?.candles.slice(-250) ?? [], every = c.filter((_, i) => i % 3 === (c.length - 1) % 3);
  const over = c.length ? (c[c.length - 1].c / c[0].c - 1) * 100 : null, d = zone({ day: "numeric", month: "short", year: "2-digit" }), m = zone({ month: "short" });
  return (
    <Card title={f.data?.name && f.data.name !== symbol ? `${symbol}, ${f.data.name}` : symbol} note={over !== null ? <em className={over < 0 ? "dn" : "up"}>{pct(over)} in a year</em> : ""} href={`/crowler?s=${encodeURIComponent(symbol)}`}>
      {every.length ? <Trend height={150} label={`${symbol}, one year`} say={(n) => rupees(n)} dots={every.map((x) => ({ at: d.format(x.t), tick: m.format(x.t), v: x.c }))} /> : <p className="ak-wait">{f.loading ? "Fetching a year of prices" : "No prices for this one just now."}</p>}
      <p className="ak-fine">Past prices only. Not SEBI-registered investment advice.</p>
    </Card>
  );
}
function Sources({ items, title }: { items: { title: string; url: string; from?: string }[]; title: string }) {
  const ok = items.filter((x) => /^https?:\/\//.test(x.url)).slice(0, 6);
  return ok.length ? <Card title={title}><ol className="ak-src">{ok.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a><small>{s.from || new URL(s.url).hostname.replace(/^www\./, "")}</small></li>)}</ol></Card> : null;
}

/** The card for one finished tool, or null when a line will do. */
/** A mix to press play on. Nothing starts by itself. */
function SoundCard({ mix }: { mix: Mix }) {
  const on = useSound((s) => s.on && s.mix.name === mix.name && sayMix(s.mix) === sayMix(mix)), s = useSound.getState();
  return <Card title={mix.name} note={sayMix(mix)} href="/sound"><button className="act go" onClick={() => { if (on) s.stop(); else void s.play(mix); }}>{on ? <Pause aria-hidden /> : <Play aria-hidden />} {on ? "Pause" : "Play"}</button></Card>;
}

export function cardFor(tool: string, input: unknown, output: unknown): ReactNode {
  const o = (output ?? {}) as Bag, i = (input ?? {}) as Bag;
  if (o.ok === false) return null;
  switch (tool) {
    case "show_chart": return o.chart ? <ChartCard chart={o.chart as Chart} /> : null;
    case "plan_my_day": return Array.isArray(o.blocks) ? <PlanCard plan={o as unknown as DayPlan} /> : null;
    case "draw_board": return <Card title={String(o.title)} note={count(Number(o.things), "note")} href={String(o.page)}><Link href={String(o.page)} className="ak-draw"><Drawing of={(o.sketch ?? null) as Sketch | null} /></Link></Card>;
    case "list_tasks": return <Tasks tasks={list<Task>(o.tasks)} />;
    case "create_task": case "create_note": case "create_reminder": case "log_expense": case "log_income": case "set_balance": case "log_workout": case "log_food": case "log_water": case "make_routine": case "make_automation": case "complete_task": return <Made tool={tool} output={o} input={i} />;
    case "play_sound": return o.mix ? <SoundCard mix={o.mix as Mix} /> : null;
    case "show_picture": return <PictureCard of={String(o.of ?? "")} at={Number(o.at) || 0} />;
    case "money_status": return <Money o={o} />;
    case "budget_status": return <Budget o={o} />;
    case "spending_summary": return <Spending o={o} />;
    case "health_status": return <Health o={o} />;
    case "habits": return o.habits ? <HabitRows o={o} /> : null;
    case "my_assets": return <Assets o={o} />;
    case "portfolio_status": return <Holdings o={o} />;
    case "stock_market": return <Market o={o} />;
    case "company_file": return <Company symbol={String(o.symbol)} />;
    case "calendar_events": { const e = list<{ summary: string; start: string }>(o.events); return e.length ? <Card title="Coming up" href="/calendar"><ul className="ak-list">{e.slice(0, 7).map((x, n) => <li key={n}><span>{x.summary}</span><small>{x.start.length <= 10 ? dayFmt.format(utc(x.start)) : when(x.start)}</small></li>)}</ul></Card> : null; }
    case "list_reminders": { const r = list<{ text: string; remindAt: string }>(o.reminders); return r.length ? <Card title={count(r.length, "reminder")}><ul className="ak-list">{r.slice(0, 7).map((x, n) => <li key={n}><span>{x.text}</span><small>{when(x.remindAt)}</small></li>)}</ul></Card> : null; }
    case "news_search": return <Sources title="In the papers" items={list<{ title: string; url: string; source?: string }>(o.articles ?? o.results).map((a) => ({ title: a.title, url: a.url, from: a.source }))} />;
    case "web_search": case "find_papers": return <Sources title={tool === "web_search" ? "From the web" : "Papers"} items={list<{ title: string; url?: string }>(o.results ?? o.papers).map((a) => ({ title: a.title, url: String(a.url ?? "") }))} />;
    case "draft_email": return <Card title="Draft in Gmail" note="not sent"><p className="ak-say"><b>{String(o.subject)}</b> to {String(o.to)}</p><p className="ak-mail">{String(i.body ?? "")}</p></Card>;
    default: return null;
  }
}

/** What it looked at, in the words for it. */
const DID: Record<string, string> = {
  list_tasks: "your tasks", calendar_events: "your calendar", unread_emails: "your inbox", read_mail: "your mail", career_mail: "your job mail", triage_inbox: "your inbox", list_reminders: "your reminders",
  knowledge_search: "your knowledge", recall_memory: "what it remembers", web_search: "the web", news_search: "the papers", github_status: "GitHub", list_github_repos: "your repositories", linkedin_activity: "LinkedIn", where_am_i: "where you are",
  spotify_now: "what's playing", spotify_control: "the music", local_files: "your files", list_files: "your files", read_file: "a file", stock_market: "the market", company_file: "five years of prices", watch_company: "your watchlist", market_school: "the market school",
  my_assets: "what you own", my_products: "your products", portfolio_status: "your portfolio", spending_summary: "your spending", budget_status: "your budget", money_status: "your balance", health_status: "your health", fitness_status: "your training and food", muscle_guide: "the muscle guide", joint_guide: "the joint guide", habits: "your habits", keeping_up: "who and what is due",
  career_pipeline: "your applications", list_automations: "your automations", task_details: "a task", study_status: "your study", subject_status: "your subjects", study_today: "tonight's study", training_progress: "your lifts", research_topic: "the research", find_papers: "the papers on it",
  dossier: "the file on it", whats_off: "what's off", readiness_check: "how ready you are", attention_drift: "where your time goes", shadow_book: "the trades not made", sitrep: "everything at once", overnight_report: "last night", calibration_check: "your past calls", show_chart: "your records", plan_my_day: "your day",
};
const DOES: Record<string, string> = {
  create_task: "Adding a task", complete_task: "Ticking it off", create_note: "Writing a note", create_reminder: "Setting a reminder", snooze_reminder: "Moving a reminder", log_expense: "Writing down what you spent", log_income: "Writing down what came in", set_balance: "Setting your balance", log_workout: "Logging the session", log_food: "Writing down what you ate", log_water: "Writing down the water", make_routine: "Writing the routine", remember: "Remembering that",
  connected_apps: "Your apps", send_to_app: "Sending it on", make_automation: "Writing an automation", play_sound: "Mixing a sound", show_picture: "Drawing it", draft_email: "Drafting an email", draft_reply: "Drafting a reply", draw_board: "Drawing it", add_asset: "Putting it on the books", product_update: "Writing it down", create_calendar_event: "Your calendar", move_calendar_event: "Your calendar", cancel_calendar_event: "Your calendar",
  create_github_repo: "A new repository", phone_action: "Your phone", set_reminder_lead: "Reminder timing", career_update: "Your applications", log_study: "Logging study", log_subject_session: "Logging study", mark_unit: "Marking a unit", plan_study: "Planning study", save_paper: "Saving a paper", record_decision: "Recording the decision", argue_against: "Arguing the other side", play_it_out: "Playing it out", link_items: "Linking them",
};
const named = (t: string) => DOES[t] ?? cap(DID[t] ?? t.replace(/_/g, " "));

/** Everything it did that has nothing to draw, on one line. */
export function Did({ tools }: { tools: { name: string; state: string; error?: string }[] }) {
  const failed = tools.filter((t) => t.state === "failed"), off = tools.filter((t) => t.state === "denied"), busy = tools.filter((t) => t.state === "busy"), done = tools.filter((t) => t.state === "done");
  const looked = [...new Set(done.filter((t) => DID[t.name]).map((t) => DID[t.name]))], did = [...new Set(done.filter((t) => !DID[t.name]).map((t) => named(t.name)))];
  return (
    <>
      {done.length > 0 && <p className="ak-did"><Check aria-hidden />{[looked.length ? `Looked at ${looked.length > 1 ? `${looked.slice(0, -1).join(", ")} and ${looked.at(-1)}` : looked[0]}` : "", ...did].filter(Boolean).join(". ")}</p>}
      {busy.length > 0 && <p className="ak-did" role="status"><Loader2 className="turn" aria-hidden />{[...new Set(busy.map((t) => named(t.name)))].join(", ")}</p>}
      {off.map((t, i) => <p key={`o${i}`} className="ak-did"><X aria-hidden />{named(t.name)}: left alone</p>)}
      {failed.map((t, i) => <p key={`f${i}`} className="ak-did dn"><X aria-hidden />{named(t.name)}: {t.error || "it didn't work"}</p>)}
    </>
  );
}

/** Something that reaches outside, or can't be undone, waiting for a yes. */
export function AskFirst({ tool, input, seen, onSay }: { tool: string; input: unknown; /** The events it has been shown, to say which one this is. */ seen: { id?: string; summary: string; start: string }[]; onSay: (yes: boolean) => void }) {
  const i = (input ?? {}) as Bag, [said, setSaid] = useState(false), ev = seen.find((e) => e.id === i.id), which = ev ? `"${ev.summary}", ${ev.start.length <= 10 ? dayFmt.format(utc(ev.start)) : when(ev.start)}` : "";
  const lost = "It hasn't said which event this is. Say no, and ask it to look first.";
  const what: Record<string, [string, string]> = {
    create_calendar_event: [`Put "${String(i.summary)}" in your calendar?`, [when(i.start), i.location ? String(i.location) : ""].filter(Boolean).join(", ")],
    move_calendar_event: [which ? `Change ${which}?` : "Change this event?", !which ? lost : [i.summary ? `to "${String(i.summary)}"` : "", when(i.start), i.location ? String(i.location) : ""].filter(Boolean).join(", ")],
    cancel_calendar_event: [which ? `Cancel ${which}?` : "Cancel this event?", which ? "It can't be put back from here." : lost],
    create_github_repo: [`Make a repository called "${String(i.name ?? "")}"?`, "On your GitHub account."],
    phone_action: ["Do this on your phone?", Object.values(i).filter((v) => typeof v === "string").join(", ").slice(0, 200)],
  };
  const [q, more] = what[tool] ?? [`${named(tool)}. Go ahead?`, ""];
  const say = (yes: boolean) => { setSaid(true); sound.tick(); onSay(yes); };
  return <article className="ak-card ak-yes" role="group" aria-label={q}><header><h3>{q}</h3></header>{more && <p className="ak-say">{more}</p>}<footer><button className="ak-do go" disabled={said} onClick={() => say(true)}>Yes, do it</button><button className="ak-do" disabled={said} onClick={() => say(false)}>No</button></footer></article>;
}
