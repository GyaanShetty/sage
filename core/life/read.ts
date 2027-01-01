import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { TZ, tzDay, tzHour } from "@/lib/config";
import { within } from "@/lib/budget";
import { rupees } from "@/lib/money";
import type { HabitState } from "@/core/habits";
import { sayEvery, untilBirthday, type State } from "@/core/upkeep";
import {
  AREAS, areaOf, habitDays, habitWeeks, healthDays, isArea, minuteDays, minuteWeeks, moneyDays, noticed, share, spanOf, spread, todoDays, upkeepDays, weekShares,
  type Area, type AreaId, type Days, type Fact, type Goal, type Hours, type Life, type Next, type Slot, type Todo,
} from "./index";

/**
 * Fetching a year for ./index to add up.
 *
 * One sweep of the event log brings nearly all of it. The parts that ask
 * somebody else, the calendar and the vault's prices, each have a clock of
 * their own, and the page goes without them rather than waiting.
 */

type Bag = Record<string, unknown>;
interface Row { id: string; type: string; payload: Bag; createdAt: string }

const LOGGED = [
  "health.report", "health.dayClosed", "health.workout", "finance.expense", "finance.budget", "task.done", "code.push", "product.work",
  "study.session", "focus.session", "skill.log", "school.check", "habit.tick", "people.touch", "house.done",
];
const GOAL = "life.goal";
const goalId = (a: AreaId) => `${GOAL}.${a}`;

const utc = (t: unknown): string => { const s = String(t ?? ""); return /(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`; };
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const dayOf = (t: unknown): string | null => { const at = Date.parse(utc(t)); return Number.isFinite(at) ? dayFmt.format(at) : null; };
const minuteOf = (t: unknown): number => { const [h, m] = clockFmt.format(new Date(utc(t))).split(":").map(Number); return (h % 24) * 60 + m; };
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const compact = (n: number) => { const a = Math.abs(n), s = n < 0 ? "-₹" : "₹"; return a >= 1e7 ? `${s}${(a / 1e7).toFixed(2)}cr` : a >= 1e5 ? `${s}${(a / 1e5).toFixed(1)}L` : rupees(n); };
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m` : `${Math.round(min)}m`);

/** Everything logged since then. PostgREST hands over a thousand at a time. */
async function since(iso: string, types: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 0; page < 8; page++) {
    const { data, error } = await db.from("Event").select("id, type, payload, createdAt").eq("userId", DEFAULT_USER_ID).in("type", types)
      .gte("createdAt", iso).order("createdAt", { ascending: false }).order("id").range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Row[]).map((r) => ({ ...r, payload: r.payload ?? {} })));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

const ofType = (rows: Row[], t: string) => rows.filter((r) => r.type === t);
/** The day a row is about, which isn't always the day it was typed. */
const about = (r: Row): string | null => {
  const p = r.payload;
  if (typeof p.day === "string" && /^\d{4}-\d\d-\d\d$/.test(p.day)) return p.day;
  if (typeof p.date === "string") return /^\d{4}-\d\d-\d\d$/.test(p.date) ? p.date : dayOf(p.date);
  return dayOf(typeof p.at === "string" ? p.at : r.createdAt);
};

async function minutesLearnt(rows: Row[]): Promise<{ day: string; from: number; minutes: number }[]> {
  const { lessonAt, minutesOf } = await import("@/core/school/course");
  return rows.flatMap((r) => {
    const lesson = r.type === "school.check" ? lessonAt(String(r.payload.lesson)) : undefined;
    const n = lesson ? minutesOf(lesson) : ["study.session", "focus.session", "skill.log"].includes(r.type) ? num(r.payload.minutes) : 0;
    const day = about(r);
    // Logged when it ended, so it began that much earlier.
    return n > 0 && day ? [{ day, from: Math.max(0, minuteOf(r.payload.at ?? r.createdAt) - n), minutes: Math.min(n, 960) }] : [];
  });
}

interface Tasked extends Todo { title: string; priority: number; area: AreaId; at: string }
async function allTasks(): Promise<Tasked[]> {
  const from = new Date(Date.now() - 400 * 86_400_000).toISOString();
  const [tasks, meta] = await Promise.all([
    db.from("Task").select("id, title, status, priority, dueAt, createdAt").eq("userId", DEFAULT_USER_ID).neq("status", "cancelled")
      .or(`status.neq.done,createdAt.gte.${from}`).order("createdAt", { ascending: false }).limit(1000),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", "task.meta").limit(1000),
  ]);
  if (tasks.error) throw new Error(tasks.error.message);
  const tags = new Map((meta.data ?? []).map((r) => { const p = r.payload as { taskId?: string; tags?: string[] }; return [p.taskId, p.tags?.find(isArea)] as const; }));
  return (tasks.data ?? []).map((t) => ({
    id: t.id as string, title: t.title as string, priority: num(t.priority), done: t.status === "done",
    due: t.dueAt ? dayOf(t.dueAt) : null, at: t.dueAt ? utc(t.dueAt) : "", area: (tags.get(t.id as string) as AreaId | undefined) ?? "work",
  }));
}

interface Diary { text: string; start: string; minutes: number; area: AreaId }
/** Everything with a time on one day: the calendars, the timetable, and reminders. */
export async function diary(day: string): Promise<Diary[]> {
  const start = new Date(`${day}T00:00:00Z`);
  // Midnight here, whatever the server's clock is set to.
  start.setTime(start.getTime() - offsetAt(start));
  const end = new Date(start.getTime() + 86_400_000);
  const [events, subjects, reminders] = await Promise.all([
    within((async () => (await import("@/core/calendar")).eventsBetween(start, end))(), 5000, []),
    within((async () => (await import("@/core/study/subjects")).listSubjects())(), 4000, []),
    within((async () => (await db.from("Reminder").select("text, remindAt").eq("userId", DEFAULT_USER_ID).gte("remindAt", start.toISOString()).lt("remindAt", end.toISOString()).limit(40)).data ?? [])(), 4000, []),
  ]);
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const out: Diary[] = [
    ...events.filter((e) => !e.allDay && dayOf(e.start) === day).map((e) => ({ text: e.summary, start: new Date(e.start).toISOString(), minutes: Math.max(5, Math.min(1440, (Date.parse(e.end || e.start) - Date.parse(e.start)) / 60_000 || 30)), area: areaOf(e.summary) })),
    ...subjects.flatMap((s) => s.slots.filter((x) => x.weekday === weekday).map((x) => ({ text: s.name, start: new Date(start.getTime() + x.startMin * 60_000).toISOString(), minutes: x.minutes, area: "learning" as AreaId }))),
    // A nudge about a meeting is not a second meeting.
    ...reminders.filter((r) => !/\[prep:/.test(String(r.text))).map((r) => ({ text: String(r.text), start: utc(r.remindAt), minutes: 5, area: areaOf(String(r.text)) })),
  ];
  return out.filter((e, i) => out.findIndex((x) => x.text === e.text && x.start === e.start) === i).sort((a, b) => a.start.localeCompare(b.start));
}
function offsetAt(d: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(d).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - d.getTime();
}

/** How long something with no length is drawn as. The page says so. */
const MARK = 5;
const WHOSE: Record<string, AreaId> = { "task.done": "work", "code.push": "work", "product.work": "work", "finance.expense": "money", "habit.tick": "habits", "people.touch": "people", "house.done": "house", "health.workout": "health" };

function hoursOf(day: string, rows: Row[], events: Diary[], learnt: { day: string; from: number; minutes: number }[], tasks: Tasked[]): Hours {
  const out = Object.fromEntries(AREAS.map((a) => [a.id, Array<number>(24).fill(0)])) as Hours["rows"];
  for (const e of events) spread(out[e.area], minuteOf(e.start), e.minutes);
  for (const l of learnt) if (l.day === day) spread(out.learning, l.from, l.minutes);
  for (const r of rows) {
    // Only rows written on the day they're about: a date typed in later has no hour.
    if (!(r.type in WHOSE) || about(r) !== day || dayOf(r.createdAt) !== day) continue;
    const long = r.type === "health.workout" ? Math.min(300, num(r.payload.minutes)) || MARK : MARK;
    const task = r.type === "task.done" ? tasks.find((t) => t.id === r.payload.taskId) : undefined;
    spread(out[task?.area ?? WHOSE[r.type]], minuteOf(r.createdAt) - (long > MARK ? long : 0), long);
  }
  for (const t of tasks) if (!t.done && t.due === day) spread(out[t.area], minuteOf(t.at), MARK);
  return { day, rows: out };
}

/** One day's hours, for looking back. */
export async function readHours(day: string): Promise<Hours> {
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString();
  const [rows, events, tasks] = await Promise.all([since(from, LOGGED), diary(day), allTasks()]);
  return hoursOf(day, rows, events, await minutesLearnt(rows), tasks);
}

/* ── goals and to-dos ────────────────────────────────────────────────── */

export async function saveGoal(area: AreaId, raw: { text?: unknown; by?: unknown; done?: unknown }): Promise<void> {
  const text = typeof raw.text === "string" ? raw.text.trim().slice(0, 120) : "";
  if (!text) {
    const { error } = await db.from("Event").delete().eq("id", goalId(area)).eq("userId", DEFAULT_USER_ID);
    if (error) throw new Error(error.message);
    return;
  }
  const by = typeof raw.by === "string" && /^\d{4}-\d\d-\d\d$/.test(raw.by) ? raw.by : undefined;
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id: goalId(area), userId: DEFAULT_USER_ID, type: GOAL, payload: { area, text, by, done: Math.min(100, Math.max(0, Math.round(num(raw.done)))) } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

/* ── the page ────────────────────────────────────────────────────────── */

const taskNext = (t: Tasked, today: string): Next => ({
  id: `t:${t.id}`, text: t.title, late: !!t.due && t.due < today, detail: t.due ? (t.due < today ? "late" : t.due === today ? "today" : sayDay(t.due)) : undefined, href: "/workspace",
  act: { url: `/api/task/${encodeURIComponent(t.id)}`, method: "PATCH", on: { status: "done" }, off: { status: "todo" }, scope: "tasks" },
});
const sayDay = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const sayLeft = (n: number) => (n < 0 ? `${plural(-n, "day")} late` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

const upkeepNext = (side: "people" | "house", all: State[]): Next[] => all.filter((t) => !t.over && t.left !== null && t.left <= 2).slice(0, 6).map((t) => ({
  id: `${side}:${t.id}`, text: side === "people" ? `Talk to ${t.name}` : t.name, detail: sayLeft(t.left!), late: t.left! < 0, href: `/${side}`,
  act: { url: `/api/upkeep?side=${side}`, method: "POST", on: { action: "mark", id: t.id, on: true }, off: { action: "mark", id: t.id, on: false }, scope: side },
}));

export async function readLife(now = new Date()): Promise<Life> {
  const today = tzDay(now), hour = tzHour(now), span = spanOf(today), last7 = new Set(span.slice(-7)), month = today.slice(0, 7);
  const from = new Date(Date.parse(`${span[0]}T00:00:00Z`) - 86_400_000).toISOString();
  const soon = <T,>(load: () => Promise<T>, otherwise: T, ms = 6000) => within(load(), ms, otherwise);

  // The first two are the page. The rest it can do without.
  const [rows, tasks, habits, people, house, goals, health, subjects, regs, exams, cards, events, runs] = await Promise.all([
    since(from, LOGGED), allTasks(),
    soon<HabitState[]>(async () => (await import("@/core/habits/store")).listHabits(today), []),
    soon<State[]>(async () => (await import("@/core/upkeep/store")).listThings("people", today), []),
    soon<State[]>(async () => (await import("@/core/upkeep/store")).listThings("house", today), []),
    soon(async () => (await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", GOAL).limit(20)).data ?? [], []),
    soon(async () => { const h = await import("@/core/health/store"); const [goal, days] = await Promise.all([h.getGoals(), h.listDays(366)]); return { goal, days, tidy: h.normaliseWorkout }; }, null),
    soon(async () => (await import("@/core/study/subjects")).listSubjects(), []),
    soon(async () => (await import("@/core/registers")).readRegisters(), null, 9000),
    soon(async () => { const x = await import("@/core/exam"); const e = x.nextExam(await x.listExams(), now); return e ? { subject: e.subject, days: x.daysUntil(e.at, now) } : null; }, null),
    soon(async () => (await db.from("Event").select("id", { count: "exact", head: true }).eq("userId", DEFAULT_USER_ID).eq("type", "review.card").lte("payload->>dueAt", now.toISOString())).count ?? 0, 0),
    diary(today),
    soon(async () => { const [{ readRuns }, { assessJobs }, { JOBS }] = await Promise.all([import("@/core/ops/heartbeat"), import("@/core/ops/pulse"), import("@/core/ops/jobs")]); return assessJobs(JOBS, await readRuns(), now); }, []),
  ]);

  /* health */
  const metrics = new Map((health?.days ?? []).map((d) => [d.day, { ...d }]));
  for (const r of ofType(rows, "health.dayClosed")) {
    const day = String(r.payload.day), steps = num(r.payload.steps);
    if (steps > 0 && !metrics.get(day)?.steps) metrics.set(day, { ...(metrics.get(day) ?? { day, sleepHours: null, activeKcal: null, restingHr: null, distanceKm: null, weightKg: null, waterMl: null, spo2: null, dietaryKcal: null, proteinG: null }), steps });
  }
  const goal = health?.goal ?? { steps: 8000, sleepHours: 7.5, activeKcal: 400, waterMl: 2500, workoutsPerWeek: 4 };
  const workouts = health ? ofType(rows, "health.workout").map((r) => health.tidy(r.id, r.payload, r.createdAt)) : [];

  /* work */
  const doneOn = new Map(ofType(rows, "task.done").map((r) => [String(r.payload.taskId), about(r) ?? today]));
  const shipped = [
    ...ofType(rows, "code.push").map(about),
    ...ofType(rows, "product.work").map((r) => (typeof r.payload.done === "string" ? dayOf(r.payload.done) : null)),
  ].filter((d): d is string => !!d);

  /* money */
  const spent = ofType(rows, "finance.expense").flatMap((r) => { const day = about(r); return day ? [{ day, amount: num(r.payload.amount), recurring: r.payload.recurring === true }] : []; });
  const caps = new Map<string, number>();
  for (const r of ofType(rows, "finance.budget")) {
    const p = r.payload as { month?: string; lines?: { bucket?: string; limit?: number }[] };
    if (p.month && !caps.has(p.month)) caps.set(p.month, (p.lines ?? []).filter((l) => l.bucket !== "savings").reduce((a, l) => a + num(l.limit), 0));
  }

  /* learning */
  const learnt = await minutesLearnt(rows), minutes = new Map<string, number>();
  for (const l of learnt) minutes.set(l.day, (minutes.get(l.day) ?? 0) + l.minutes);
  const asked = subjects.reduce((a, s) => a + s.targetHoursPerWeek * 60, 0), aWeek = asked || 210;

  const grid: Record<AreaId, Days> = {
    health: healthDays([...metrics.values()], workouts, goal),
    work: new Map(), money: moneyDays(spent, (m) => caps.get(m) || null), learning: minuteDays(minutes, aWeek),
    habits: habitDays(habits, span), people: upkeepDays(people, span), house: upkeepDays(house, span),
  };
  // A task counts for the area it's tagged with, and for work when it has no tag.
  const tagged = new Map(tasks.map((t) => [t.id, t.area]));
  const blend: Partial<Record<AreaId, Days>> = {};
  for (const a of AREAS) {
    const d = todoDays(tasks.filter((t) => t.area === a.id), new Map([...doneOn].filter(([id]) => (tagged.get(id) ?? "work") === a.id)), today);
    if (a.id === "work") for (const day of shipped) d.set(day, [(d.get(day)?.[0] ?? 0) + 1, (d.get(day)?.[1] ?? 0) + 1]);
    if (!d.size) continue;
    blend[a.id] = d;
    for (const [day, p] of d) { const was = grid[a.id].get(day); grid[a.id].set(day, was ? [was[0] + p[0], was[1] + p[1]] : [...p]); }
  }
  const days = Object.fromEntries(AREAS.map((a) => [a.id, span.map((d) => share(grid[a.id].get(d)))])) as Life["days"];
  const weeks = Object.fromEntries(AREAS.map((a) => [a.id, weekShares(grid[a.id], span)])) as Life["weeks"];
  // These two are promises about a week, so a week is marked as one.
  if (!blend.learning) weeks.learning = minuteWeeks(minutes, aWeek, span);
  if (!blend.habits) weeks.habits = habitWeeks(habits, span);

  /* what each area says */
  const goalOf = new Map(goals.map((g) => { const p = g.payload as Goal & { area: AreaId }; return [p.area, { text: p.text, by: p.by, done: num(p.done) } as Goal]; }));
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.priority - b.priority);
  const todos = (a: AreaId, n = 5) => open.filter((t) => t.area === a).slice(0, n).map((t) => taskNext(t, today));
  const facts = (...list: (Fact | false | null | undefined)[]) => list.filter((f): f is Fact => !!f);
  const vault = regs?.vault, school = regs?.school, products = regs?.products ?? [];

  const night = metrics.get(today)?.sleepHours ?? null, lastDay = [...metrics.values()].filter((m) => m.steps || m.sleepHours).sort((a, b) => b.day.localeCompare(a.day))[0];
  const trained = workouts.filter((w) => last7.has(w.day)).length, nowBody = metrics.get(today);
  const late = open.filter((t) => t.area === "work" && t.due && t.due < today).length, dueNow = open.filter((t) => t.area === "work" && t.due === today).length, workOpen = open.filter((t) => t.area === "work").length;
  const down = products.filter((p) => p.up === false);
  const monthSpent = spent.filter((e) => e.day.startsWith(month)).reduce((a, e) => a + e.amount, 0), weekSpent = spent.filter((e) => last7.has(e.day)).reduce((a, e) => a + e.amount, 0), cap = caps.get(month) ?? 0;
  const weekMinutes = [...minutes].filter(([d]) => last7.has(d)).reduce((a, [, n]) => a + n, 0);
  const ticked = habits.filter((h) => h.today).length, longest = [...habits].sort((a, b) => b.streak - a.streak)[0], risk = habits.filter((h) => h.atRisk);
  const lateOf = (all: State[]) => all.filter((t) => !t.over && t.left !== null && t.left <= 0);
  const cakes = people.filter((p) => p.birthday).map((p) => ({ name: p.name, in: untilBirthday(p.birthday!, today)! })).sort((a, b) => a.in - b.in);
  const quiet = [...people].filter((p) => p.last).sort((a, b) => a.last!.localeCompare(b.last!))[0];
  const nextJob = house.find((h) => !h.over && h.left !== null && h.left > 0);

  const areas: Area[] = [
    {
      id: "health", goal: goalOf.get("health") ?? null,
      ...(night ? { value: hm(night * 60), say: "slept" } : nowBody?.steps ? { value: nowBody.steps.toLocaleString("en-IN"), say: "steps today" } : { value: "No reading", say: lastDay ? `last one ${sayDay(lastDay.day)}` : "nothing sent yet" }),
      next: [
        ...todos("health"),
        ...(trained < goal.workoutsPerWeek ? [{ id: "h:train", text: "Log a workout", detail: `${trained} of ${goal.workoutsPerWeek} this week`, href: "/health" }] : []),
        ...(!nowBody?.steps && !night ? [{ id: "h:read", text: "Send today's steps and sleep", href: "/health" }] : []),
      ],
      facts: facts(
        nowBody?.steps ? { label: "Steps today", value: `${nowBody.steps.toLocaleString("en-IN")} of ${goal.steps.toLocaleString("en-IN")}` } : null,
        lastDay?.restingHr ? { label: "Resting heart rate", value: String(Math.round(lastDay.restingHr)) } : null,
        { label: "Workouts, 7 days", value: `${trained} of ${goal.workoutsPerWeek}` },
        nowBody?.waterMl ? { label: "Water", value: `${(nowBody.waterMl / 1000).toFixed(1)} of ${(goal.waterMl / 1000).toFixed(1)} litres` } : null,
      ),
      opens: [{ label: "Health", href: "/health" }, { label: "Decisions", href: "/decisions" }],
    },
    {
      id: "work", goal: goalOf.get("work") ?? null,
      ...(down.length ? { value: `${down.length} down`, say: down[0].name, bad: true } : late ? { value: `${late} late`, say: `of ${plural(workOpen, "open task")}`, bad: true } : dueNow ? { value: `${dueNow} due`, say: "today" } : { value: String(workOpen), say: workOpen === 1 ? "open task" : "open tasks" }),
      next: [...down.map((p) => ({ id: `p:${p.id}`, text: `${p.name} is down`, late: true, href: `/products?p=${p.id}` })), ...todos("work", 7)],
      facts: facts(
        { label: "Finished, 7 days", value: String([...doneOn].filter(([id, d]) => last7.has(d) && (tagged.get(id) ?? "work") === "work").length + shipped.filter((d) => last7.has(d)).length) },
        ...products.slice(0, 3).map((p): Fact => ({ label: p.name, value: p.up === false ? "down" : p.open ? `${p.open} to do` : p.up ? "up" : p.stage, bad: p.up === false })),
      ),
      opens: [{ label: "Workspace", href: "/workspace" }, { label: "Products", href: "/products" }, { label: "Mail", href: "/mail" }, { label: "Career", href: "/career" }, { label: "Code", href: "/code" }],
    },
    {
      id: "money", goal: goalOf.get("money") ?? null,
      ...(vault?.count ? { value: compact(vault.net), say: vault.missing ? `net worth, less ${plural(vault.missing, "share")}` : "net worth", bad: vault.net < 0 } : { value: rupees(monthSpent), say: "spent this month" }),
      next: [
        ...todos("money"),
        ...(vault?.dates ?? []).filter((d) => d.days <= 14).slice(0, 5).map((d) => ({ id: `d:${d.item}-${d.what}`, text: `${d.name}: ${d.what}`, detail: d.say, late: d.late, href: "/assets" })),
        ...(!cap ? [{ id: "m:plan", text: "Set this month's budget", href: "/budget" }] : []),
        ...(!vault?.count ? [{ id: "m:own", text: "Write down what you own and owe", href: "/assets" }] : []),
      ],
      facts: facts(
        vault?.owed ? { label: "Owed", value: compact(vault.owed) } : null,
        { label: "Spent, 7 days", value: rupees(weekSpent) },
        cap ? { label: "Left this month", value: rupees(cap - monthSpent), bad: cap < monthSpent } : null,
        vault?.monthly ? { label: "Leaves every month", value: rupees(vault.monthly) } : null,
      ),
      opens: [{ label: "Assets", href: "/assets" }, { label: "Budget", href: "/budget" }, { label: "Portfolio", href: "/portfolio" }, { label: "Stocks", href: "/crowler" }, { label: "Markets", href: "/markets" }],
    },
    {
      id: "learning", goal: goalOf.get("learning") ?? null,
      ...(exams && exams.days <= 21 ? { value: plural(exams.days, "day"), say: `to ${exams.subject}`, bad: exams.days <= 3 } : weekMinutes ? { value: hm(weekMinutes), say: "in 7 days" } : school ? { value: `${school.learned} of ${school.total}`, say: "market lessons" } : { value: "0m", say: "in 7 days" }),
      next: [
        ...todos("learning"),
        ...(school?.due ? [{ id: "l:due", text: `Go over ${plural(school.due, "market lesson")}`, href: "/learn" }] : []),
        ...(cards ? [{ id: "l:cards", text: `Review ${plural(cards, "flashcard")}`, href: "/review" }] : []),
        ...(school?.next ? [{ id: "l:next", text: school.next.title, detail: "next lesson", href: `/learn?l=${school.next.id}` }] : []),
      ],
      facts: facts(
        { label: asked ? "Studied, 7 days" : "Studied, 7 days, of 3h 30m", value: asked ? `${hm(weekMinutes)} of ${hm(asked)}` : hm(weekMinutes) },
        exams ? { label: `${exams.subject} exam`, value: sayLeft(exams.days), bad: exams.days <= 3 } : null,
        school ? { label: "Market lessons", value: `${school.learned} of ${school.total}` } : null,
      ),
      opens: [{ label: "Study", href: "/study" }, { label: "Market school", href: "/learn" }, { label: "Exams", href: "/exam" }, { label: "Flashcards", href: "/review" }, { label: "Skills", href: "/education" }],
    },
    {
      id: "habits", goal: goalOf.get("habits") ?? null,
      ...(habits.length ? { value: `${ticked} of ${habits.length}`, say: "today" } : { value: "None yet", say: "pick one to start" }),
      next: [
        ...todos("habits"),
        ...habits.filter((h) => !h.today).map((h): Next => ({
          id: `habit:${h.id}`, text: h.name, detail: h.atRisk ? "today matters" : h.perWeek < 7 ? `${h.week} of ${h.perWeek} this week` : undefined, href: "/habits",
          act: { url: "/api/habits", method: "POST", on: { action: "tick", id: h.id, on: true, name: h.name }, off: { action: "tick", id: h.id, on: false, name: h.name }, scope: "habits" },
        })),
        ...(!habits.length ? [{ id: "habit:new", text: "Add your first habit", href: "/habits" }] : []),
      ],
      facts: facts(
        longest?.streak ? { label: longest.name, value: `${plural(longest.streak, longest.unit)} running` } : null,
        longest ? { label: "Longest ever", value: (() => { const b = [...habits].sort((x, y) => y.best - x.best)[0]; return `${plural(b.best, b.unit)}, ${b.name}`; })() } : null,
        risk.length ? { label: "Ends tonight", value: String(risk.length), bad: true } : null,
      ),
      opens: [{ label: "Habits", href: "/habits" }, { label: "Morning", href: "/morning" }],
    },
    {
      id: "people", goal: goalOf.get("people") ?? null,
      ...(!people.length ? { value: "No one yet", say: "add who matters" } : lateOf(people).length ? { value: String(lateOf(people).length), say: "to talk to", bad: lateOf(people).some((p) => p.left! < -7) } : { value: "All in touch", say: people.length === 1 ? "1 person" : `${people.length} people` }),
      next: [
        ...todos("people"), ...upkeepNext("people", people),
        ...cakes.filter((c) => c.in <= 7).map((c) => ({ id: `c:${c.name}`, text: `${c.name}'s birthday`, detail: sayLeft(c.in), href: "/people" })),
        ...(!people.length ? [{ id: "p:new", text: "Add someone to keep up with", href: "/people" }] : []),
      ],
      facts: facts(
        people.length > 0 && { label: "People", value: String(people.length) },
        quiet && { label: `Last spoke to ${quiet.name}`, value: sayDay(quiet.last!) },
        cakes[0] && { label: `${cakes[0].name}'s birthday`, value: sayLeft(cakes[0].in) },
      ),
      opens: [{ label: "People", href: "/people" }, { label: "Mail", href: "/mail" }, { label: "Calendar", href: "/calendar" }],
    },
    {
      id: "house", goal: goalOf.get("house") ?? null,
      ...(!house.length ? { value: "No jobs yet", say: "add the first one" } : lateOf(house).length ? { value: String(lateOf(house).length), say: lateOf(house).length === 1 ? "job due" : "jobs due", bad: lateOf(house).some((h) => h.left! < 0) } : { value: "All done", say: nextJob ? `next ${sayLeft(nextJob.left!)}` : "nothing waiting" }),
      next: [...todos("house"), ...upkeepNext("house", house), ...(!house.length ? [{ id: "x:new", text: "Add a job that comes round", href: "/house" }] : [])],
      facts: facts(
        house.length > 0 && { label: "Jobs kept", value: String(house.filter((h) => !h.over).length) },
        nextJob && { label: `Next, ${nextJob.name.toLowerCase()}`, value: sayLeft(nextJob.left!) },
        house.find((h) => h.every) && { label: house.find((h) => h.every)!.name, value: sayEvery(house.find((h) => h.every)!.every) },
      ),
      opens: [{ label: "House", href: "/house" }, { label: "Assets", href: "/assets" }, { label: "Budget", href: "/budget" }],
    },
  ];

  const at = now.getTime();
  const slots: Slot[] = [
    ...events.map((e): Slot & { sort: string } => ({ at: clockFmt.format(new Date(e.start)), to: clockFmt.format(new Date(Date.parse(e.start) + e.minutes * 60_000)), hour: Math.floor(minuteOf(e.start) / 60), text: e.text, area: e.area, past: Date.parse(e.start) + e.minutes * 60_000 < at, sort: e.start })),
    // Due at midnight means due some time that day.
    ...tasks.filter((t) => t.due === today).map((t) => ({ task: t.id, done: t.done, at: minuteOf(t.at) ? clockFmt.format(new Date(t.at)) : "any time", hour: Math.floor(minuteOf(t.at) / 60), text: t.title, area: t.area, past: !t.done && minuteOf(t.at) > 0 && Date.parse(t.at) < at, sort: t.at })),
  ].sort((a, b) => a.sort.localeCompare(b.sort)).map(({ sort: _, ...s }) => s);

  const ago = (iso: string) => { const m = Math.round((at - Date.parse(iso)) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : plural(Math.round(m / 1440), "day") + " ago"; };
  const ill = (s: string) => s === "failed" || s === "late";
  const jobs = [...runs].filter((j) => ill(j.state) || j.okAt).sort((a, b) => Number(b.state === "failed") - Number(a.state === "failed") || (b.okAt ?? "").localeCompare(a.okAt ?? "")).slice(0, 5)
    .map((j) => ({ label: j.label, value: j.state === "failed" ? "failed" : j.okAt ? ago(j.okAt) : "late", bad: j.state === "failed" }));

  return { today, hour, span, days, weeks, hours: hoursOf(today, rows, events, learnt, tasks), areas, slots, jobs, late: open.filter((t) => t.due && t.due < today).length, noticed: noticed(days, weeks) };
}
