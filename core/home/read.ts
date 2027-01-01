import { tidyYours, type Tile } from "./yours";
import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { endOfTodayUtc, startOfTodayUtc, tzHour, TZ } from "@/lib/config";
import { normalise, type Placed } from "./layout";
import { connect, FACTS, labelOf, terrain, weekHours, type Point } from "./ontology";
import type { Day } from "./say";

/** Reading what the home screen draws. */

/** The columns are `timestamp` without a zone and hold UTC. Handed over bare,
 *  a browser in Bengaluru reads them five and a half hours out. */
const utc = (t: unknown): string => {
  const s = String(t ?? "");
  return /(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`;
};

/** When it happened, which for a logged expense is not when it was typed in. */
function whenOf(payload: unknown, createdAt: unknown): string {
  const p = (payload ?? {}) as { at?: unknown; date?: unknown; day?: unknown };
  for (const v of [p.at, p.date, p.day]) {
    if (typeof v !== "string") continue;
    const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T12:00:00Z` : v);
    if (Number.isFinite(t) && t <= Date.now()) return new Date(t).toISOString();
  }
  return utc(createdAt);
}

const LAYOUT = "home.layout";
const CLUSTER = "home.yours";

export interface HomeTask { id: string; title: string; priority: number; dueAt: string | null }
export interface Home {
  tasks: HomeTask[];
  doneToday: { id: string; title: string }[];
  layout: Placed[];
  day: Omit<Day, "next" | "eventsLeft">;
  recall: { text: string; at: string; href: string } | null;
}

export async function readHome(now = new Date()): Promise<Home> {
  const old = new Date(now.getTime() - 21 * 86_400_000).toISOString();
  const [tasks, done, layout, memories] = await Promise.all([
    db.from("Task").select("id, title, priority, dueAt").eq("userId", DEFAULT_USER_ID)
      .not("status", "in", '("done","cancelled")')
      .order("dueAt", { ascending: true, nullsFirst: false }).order("priority", { ascending: true }).limit(80),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", "task.done")
      .gte("createdAt", startOfTodayUtc(now)).order("createdAt", { ascending: false }).limit(40),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", LAYOUT).limit(1),
    db.from("Memory").select("content, createdAt").eq("userId", DEFAULT_USER_ID).is("supersededBy", null)
      .lt("createdAt", old).order("importance", { ascending: false }).limit(60),
  ]);
  if (tasks.error) throw new Error(tasks.error.message);

  const open: HomeTask[] = (tasks.data ?? []).map((t) => ({
    id: t.id as string, title: t.title as string, priority: Number(t.priority), dueAt: t.dueAt ? utc(t.dueAt) : null,
  }));
  const start = Date.parse(startOfTodayUtc(now)), end = Date.parse(endOfTodayUtc(now));
  // Late means the day has gone. A task due at nine this morning is still
  // today's work at ten.
  const late = open.filter((t) => t.dueAt && Date.parse(t.dueAt) < start);
  const due = open.filter((t) => t.dueAt && Date.parse(t.dueAt) >= start && Date.parse(t.dueAt) <= end);

  // One a day, the same one all day.
  const pool = memories.data ?? [];
  const pick = pool.length ? pool[Math.floor(now.getTime() / 86_400_000) % pool.length] : null;

  return {
    tasks: open,
    doneToday: (done.data ?? []).map((r) => {
      const p = r.payload as { taskId?: string; title?: string };
      return { id: String(p.taskId ?? ""), title: String(p.title ?? "") };
    }),
    layout: normalise((layout.data?.[0]?.payload as { tiles?: unknown } | undefined)?.tiles),
    day: {
      hour: tzHour(now), overdue: late.length, dueToday: due.length,
      overdueTitle: late[0]?.title, dueTitle: due[0]?.title,
    },
    recall: pick ? { text: String(pick.content), at: utc(pick.createdAt), href: "/memory" } : null,
  };
}

export async function saveLayout(tiles: unknown): Promise<Placed[]> {
  await ensureDefaultUser();
  const clean = normalise(tiles);
  // One row with a fixed id: the arrangement is a setting, not a history.
  const { error } = await db.from("Event").upsert(
    { id: LAYOUT, userId: DEFAULT_USER_ID, type: LAYOUT, payload: { tiles: clean, at: new Date().toISOString() } },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
  return clean;
}

/** How his own cluster on Home is arranged. */
export async function readYours(): Promise<Tile[]> {
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", CLUSTER).limit(1);
  if (error) throw new Error(error.message);
  return tidyYours((data?.[0]?.payload as { tiles?: unknown } | undefined)?.tiles);
}
export async function saveYours(tiles: unknown): Promise<Tile[]> {
  await ensureDefaultUser();
  const clean = tidyYours(tiles);
  const { error } = await db.from("Event").upsert({ id: CLUSTER, userId: DEFAULT_USER_ID, type: CLUSTER, payload: { tiles: clean, at: new Date().toISOString() } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return clean;
}

export interface Ontology {
  points: Point[];
  edges: [number, number][];
  /** [week][hour] for half a year, and [weekday][hour]. */
  ground: number[][];
  hours: number[][];
}

const WEEKS = 26;

export async function readOntology(now = new Date()): Promise<Ontology> {
  const mine = (table: string, cols: string, limit: number) =>
    db.from(table).select(cols).eq("userId", DEFAULT_USER_ID).order("createdAt", { ascending: false }).limit(limit);
  const [memories, notes, sources, tasks, facts] = await Promise.all([
    mine("Memory", "id, content, createdAt", 400).is("supersededBy", null),
    mine("Note", "id, title, createdAt", 250),
    mine("Source", "id, title, createdAt", 250),
    mine("Task", "id, title, createdAt", 250).neq("status", "cancelled"),
    mine("Event", "id, type, payload, createdAt", 1000).in("type", Object.keys(FACTS)),
  ]);
  const broken = [memories, notes, sources, tasks, facts].find((r) => r.error);
  if (broken?.error) throw new Error(broken.error.message);

  type Row = Record<string, unknown>;
  const rows = (r: { data: unknown }) => (r.data ?? []) as Row[];
  const points: Point[] = [
    ...rows(memories).map((m): Point => ({ id: `m:${m.id}`, kind: "memory", label: String(m.content).slice(0, 90), at: utc(m.createdAt), href: "/memory" })),
    ...rows(notes).map((n): Point => ({ id: `n:${n.id}`, kind: "note", label: String(n.title).slice(0, 90), at: utc(n.createdAt), href: `/board?n=${n.id}` })),
    ...rows(sources).map((s): Point => ({ id: `s:${s.id}`, kind: "source", label: String(s.title).slice(0, 90), at: utc(s.createdAt), href: "/knowledge" })),
    ...rows(tasks).map((t): Point => ({ id: `t:${t.id}`, kind: "task", label: String(t.title).slice(0, 90), at: utc(t.createdAt), href: "/workspace" })),
    ...rows(facts).map((e): Point => {
      const f = FACTS[String(e.type)];
      return { id: `e:${e.id}`, kind: f.kind, label: labelOf(e.payload, String(e.type).replace(".", " ")), at: whenOf(e.payload, e.createdAt), href: f.href };
    }),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // The hour comes from when the row was written. A date typed into an
  // expense has a day but no honest hour.
  const stamps = [memories, notes, sources, tasks, facts].flatMap((r) => rows(r).map((x) => utc(x.createdAt)));
  return { points, edges: connect(points), ground: terrain(stamps, WEEKS, TZ, now), hours: weekHours(stamps, TZ) };
}
