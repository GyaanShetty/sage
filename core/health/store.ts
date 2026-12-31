import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { trashRow } from "@/core/ops/trash";
import { TZ } from "@/lib/config";
import { total } from "@/core/fitness/food";
import { readFoodDays } from "./food";

/** One day's merged health metrics. Any field may be missing. */
export interface DayMetrics {
  day: string;              // YYYY-MM-DD (IST)
  steps: number | null;
  sleepHours: number | null;
  activeKcal: number | null;
  /** Rest and movement together, which is how Google Fit counts a day. */
  totalKcal?: number | null;
  restingHr: number | null;
  distanceKm: number | null;
  weightKg: number | null;
  waterMl: number | null;
  /**
   * Blood oxygen, per cent.
   *
   * The dashboard has had a Blood Oxygen trace for weeks that could never
   * fill: the tile read `spo2` and the store had no such field, so every
   * reading posted for it was dropped on ingest. A metric shown on screen
   * that the store cannot hold is worse than one that is missing, because it
   * looks like the watch is not reporting.
   */
  spo2: number | null;
  /**
   * Calories *consumed*, as distinct from `activeKcal`, which is calories
   * burned. MyFitnessPal writes intake into Apple Health, so this is the
   * field that carries it — conflating the two would net a day's eating
   * against a day's exercise and call the result a metric.
   */
  dietaryKcal: number | null;
  proteinG: number | null;
}

export interface Workout {
  id: string;
  type: string;
  minutes: number;
  intensity: "easy" | "moderate" | "hard";
  kcal: number | null;
  note?: string | null;
  day: string;
  /** "manual" was typed on this page; "hevy" came from an import or sync. */
  source: "manual" | "hevy";
}

export interface Goals {
  steps: number;
  sleepHours: number;
  activeKcal: number;
  waterMl: number;
  workoutsPerWeek: number;
}

export const DEFAULT_GOALS: Goals = {
  steps: 8000,
  sleepHours: 7.5,
  activeKcal: 400,
  waterMl: 2500,
  workoutsPerWeek: 4,
};

const REPORT = "health.report";
const WORKOUT = "health.workout";
const GOALS = "health.goals";

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

function dayOf(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
}

/** The calendar day a moment falls on, in his timezone — never the server's. */
export function dayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

export function today(): string {
  return dayKey(new Date());
}

/**
 * Normalise one raw report payload. Shortcuts and manual entries use slightly
 * different key names for the same metric, so every alias funnels to one shape.
 */
function normalise(p: Record<string, unknown>): Partial<DayMetrics> {
  const sleepMin = num(p.sleepMinutes);
  const sleepRaw = sleepMin != null ? sleepMin / 60 : num(p.sleepHours ?? p.sleep);
  return {
    steps: num(p.steps),
    // A zero-hour night means the metric wasn't captured, not that he never
    // slept — counting it as real would fabricate sleep debt.
    sleepHours: sleepRaw && sleepRaw > 0 ? sleepRaw : null,
    activeKcal: num(p.activeKcal ?? p.calories ?? p.kcal),
    totalKcal: num(p.totalKcal),
    restingHr: num(p.restingHr ?? p.hr ?? p.heartRate),
    distanceKm: num(p.distanceKm ?? p.distance),
    weightKg: num(p.weightKg ?? p.weight),
    waterMl: num(p.waterMl ?? p.water),
    // Apple Health's own names come through Shortcuts unchanged, so accept
    // them alongside the short ones rather than making him rename fields.
    spo2: num(p.spo2 ?? p.oxygenSaturation ?? p.bloodOxygen),
    dietaryKcal: num(p.dietaryKcal ?? p.dietaryEnergy ?? p.caloriesConsumed),
    proteinG: num(p.proteinG ?? p.protein),
  };
}

/**
 * Merged daily metrics, oldest first. Reports can arrive piecemeal (Shortcuts
 * often posts one metric per request), so later values overwrite earlier ones
 * for the same day — except water, which accumulates.
 */
export async function listDays(days = 30): Promise<DayMetrics[]> {
  const since = new Date();
  since.setDate(since.getDate() - days);
  // A thousand at a time, oldest first: stopping after one page would lose the newest days.
  const data: { payload: unknown; createdAt: unknown }[] = [];
  for (let page = 0; page < 5; page++) {
    const got = (await db.from("Event").select("payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", REPORT)
      .gte("createdAt", since.toISOString()).order("createdAt", { ascending: true }).order("id").range(page * 1000, page * 1000 + 999)).data ?? [];
    data.push(...got);
    if (got.length < 1000) break;
  }

  const byDay = new Map<string, DayMetrics>();
  const first = dayOf(since.toISOString());
  for (const row of data) {
    const p = (row.payload ?? {}) as Record<string, unknown>;
    // an explicit day in the payload wins, so backfills land on the right date
    const day = typeof p.day === "string" ? p.day : dayOf(row.createdAt as string);
    // A phone can send last month in one go, all of it written down today.
    if (day < first) continue;
    const cur = byDay.get(day) ?? {
      day, steps: null, sleepHours: null, activeKcal: null, spo2: null,
      dietaryKcal: null, proteinG: null,
      restingHr: null, distanceKm: null, weightKg: null, waterMl: null,
    };
    const n = normalise(p);
    for (const [k, v] of Object.entries(n) as [keyof DayMetrics, number | null][]) {
      if (v == null) continue;
      if (k === "waterMl") cur.waterMl = (cur.waterMl ?? 0) + v;
      else (cur[k] as number | null) = v;
    }
    byDay.set(day, cur);
  }
  // What was written down on the Fitness page is the fuller account of a day's food, so it stands over the phone's.
  for (const f of await readFoodDays(days).catch(() => [])) {
    if (!f.items.length) continue;
    const cur = byDay.get(f.day) ?? { day: f.day, steps: null, sleepHours: null, activeKcal: null, spo2: null, dietaryKcal: null, proteinG: null, restingHr: null, distanceKm: null, weightKg: null, waterMl: null };
    const sum = total(f.items); cur.dietaryKcal = sum.kcal; cur.proteinG = Math.round(sum.protein);
    byDay.set(f.day, cur);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** Record a metric report (manual entry or backfill). */
export async function addReport(payload: Record<string, unknown>): Promise<string> {
  const id = crypto.randomUUID();
  const { error } = await db.from("Event").insert({
    id, userId: DEFAULT_USER_ID, type: REPORT,
    payload: { ...payload, day: payload.day ?? today() },
  });
  if (error) throw new Error(error.message);
  return id;
}

/** Take back one report, by the id it was given. */
export async function dropReport(id: string): Promise<void> {
  const { error } = await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", REPORT);
  if (error) throw new Error(error.message);
}

/**
 * Two different things share the health.workout type: sessions typed into this
 * page, and sessions imported from Hevy. They have nothing in common but the
 * type name — a Hevy row carries `title`, `volumeKg` and `at`, and none of
 * `type`, `intensity` or `day`. Read raw, an imported session rendered as a
 * blank name with an undefined intensity dot, dated the day it was *imported*
 * rather than the day it was trained, and offered a delete button that a
 * re-sync would quietly undo.
 *
 * So both shapes are normalised here, once, and the origin is kept.
 */
export async function listWorkouts(days = 30): Promise<Workout[]> {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const { data } = await db
    .from("Event").select("id, payload, createdAt")
    .eq("userId", DEFAULT_USER_ID).eq("type", WORKOUT)
    // Hevy rows are inserted on import, so a session trained last week arrives
    // with today's createdAt — filter on the trained date below instead.
    .order("createdAt", { ascending: false }).limit(300);

  const cutoff = dayOf(since.toISOString());

  return (data ?? [])
    .map((r) => normaliseWorkout(r.id as string, (r.payload ?? {}) as Record<string, unknown>, r.createdAt as string))
    .filter((w) => w.day >= cutoff)
    .sort((a, b) => b.day.localeCompare(a.day));
}

export function normaliseWorkout(id: string, p: Record<string, unknown>, createdAt: string): Workout {
  // Sets logged here add up to a volume too, and are still this page's to change.
  const mine = p.by === "sage";
  const hevy = !mine && (typeof p.externalId === "string" || typeof p.volumeKg === "number");
  const at = typeof p.at === "string" ? p.at : null;
  const day = typeof p.day === "string" ? p.day : dayOf(at ?? createdAt);

  if (hevy) {
    const volume = num(p.volumeKg);
    return {
      id,
      type: (typeof p.title === "string" && p.title.trim()) || "Gym",
      minutes: Math.round(num(p.minutes) ?? 0),
      // Hevy has no intensity field. Guessing one would be inventing data, so
      // every imported session sits in the neutral middle.
      intensity: "moderate",
      kcal: null,
      note: volume ? `${Math.round(volume).toLocaleString()} kg moved` : null,
      day,
      source: "hevy",
    };
  }

  return {
    id,
    type: (typeof p.type === "string" && p.type) || "Workout",
    minutes: Math.round(num(p.minutes) ?? 0),
    intensity: (["easy", "moderate", "hard"] as const).includes(p.intensity as never)
      ? (p.intensity as Workout["intensity"])
      : "moderate",
    kcal: num(p.kcal),
    note: typeof p.note === "string" ? p.note : mine && num(p.volumeKg) ? `${Math.round(num(p.volumeKg)!).toLocaleString("en-IN")} kg moved` : null,
    day,
    source: "manual",
  };
}

export async function addWorkout(w: Partial<Workout>): Promise<string> {
  const id = crypto.randomUUID();
  await db.from("Event").insert({
    id, userId: DEFAULT_USER_ID, type: WORKOUT,
    payload: {
      type: (w.type ?? "workout").slice(0, 40),
      minutes: Math.max(0, Number(w.minutes) || 0),
      intensity: (["easy", "moderate", "hard"] as const).includes(w.intensity as never) ? w.intensity : "moderate",
      kcal: Number.isFinite(Number(w.kcal)) ? Number(w.kcal) : null,
      note: w.note ?? null,
      day: w.day ?? today(),
    },
  });
  return id;
}

export async function deleteWorkout(id: string): Promise<void> {
  await trashRow("Event", id);
}

export async function getGoals(): Promise<Goals> {
  const { data } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", GOALS)
    .order("createdAt", { ascending: false }).limit(1).maybeSingle();
  return { ...DEFAULT_GOALS, ...((data?.payload as Partial<Goals>) ?? {}) };
}

export async function setGoals(g: Partial<Goals>): Promise<Goals> {
  const merged = { ...(await getGoals()), ...g };
  await db.from("Event").insert({
    id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: GOALS, payload: merged,
  });
  return merged;
}

/** Consecutive days (ending today or yesterday) that met the step goal. */
export function stepStreak(days: DayMetrics[], goal: number): number {
  const byDay = new Map(days.map((d) => [d.day, d]));
  let streak = 0;
  const cursor = new Date();
  // allow today to be incomplete without breaking the streak
  if ((byDay.get(today())?.steps ?? 0) < goal) cursor.setDate(cursor.getDate() - 1);
  for (let i = 0; i < 365; i++) {
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(cursor);
    const d = byDay.get(key);
    if (!d || (d.steps ?? 0) < goal) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Mean of a metric across the days that reported it. */
export function average(days: DayMetrics[], key: keyof DayMetrics): number | null {
  const vals = days.map((d) => d[key]).filter((v): v is number => typeof v === "number");
  return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null;
}

/**
 * Pearson correlation between a health metric and an outcome series keyed by
 * day — e.g. does sleep actually track with how much he ships?
 */
export function correlate(days: DayMetrics[], key: keyof DayMetrics, outcome: Record<string, number>): { r: number; n: number } | null {
  const pairs: [number, number][] = [];
  for (const d of days) {
    const v = d[key];
    if (typeof v !== "number") continue;
    pairs.push([v, outcome[d.day] ?? 0]);
  }
  if (pairs.length < 5) return null;
  const n = pairs.length;
  const mx = pairs.reduce((a, p) => a + p[0], 0) / n;
  const my = pairs.reduce((a, p) => a + p[1], 0) / n;
  let num2 = 0, dx = 0, dy = 0;
  for (const [x, y] of pairs) {
    num2 += (x - mx) * (y - my);
    dx += (x - mx) ** 2;
    dy += (y - my) ** 2;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? null : { r: num2 / den, n };
}
