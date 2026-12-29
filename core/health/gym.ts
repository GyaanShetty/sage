import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { trashRow } from "@/core/ops/trash";
import { today } from "./store";
import { normaliseWorkout } from "./store";
import { sessionOf, type Exercise, type Session, type SetLog } from "./lift";

const TYPE = "health.workout";
type Bag = Record<string, unknown>;

export function sessionFrom(id: string, p: Bag, createdAt: string): Session {
  const w = normaliseWorkout(id, p, createdAt);
  const exercises = (Array.isArray(p.exercises) ? p.exercises : [])
    .map((e: Bag): Exercise => ({ name: String(e?.name ?? ""), sets: Math.max(1, Number(e?.sets) || 1), topSetKg: Number(e?.topSetKg) || null })).filter((e) => e.name);
  return { id, day: w.day, title: w.type, minutes: w.minutes, source: w.source, exercises, ...(p.by === "sage" && Array.isArray(p.log) ? { log: p.log as SetLog[] } : {}) };
}

async function rows() {
  const { data, error } = await db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", TYPE).order("createdAt", { ascending: false }).limit(400);
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; payload: Bag; createdAt: string }[];
}

export async function readGym(): Promise<{ today: string; sessions: Session[] }> {
  const from = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(Date.now() - 200 * 86_400_000);
  const all = (await rows()).map((r) => sessionFrom(r.id, r.payload ?? {}, r.createdAt));
  return { today: today(), sessions: all.filter((s) => s.day >= from).sort((a, b) => b.day.localeCompare(a.day)) };
}

/** What the page sent, held to what a set can be. */
export function tidyLog(v: unknown): SetLog[] | null {
  if (!Array.isArray(v) || v.length > 200) return null;
  const out: SetLog[] = [];
  for (const x of v as Bag[]) {
    const lift = String(x?.lift ?? "").trim().slice(0, 60), kg = Number(x?.kg), reps = Number(x?.reps), at = Date.parse(String(x?.at));
    if (!lift || !(kg >= 0 && kg <= 600) || !(reps >= 1 && reps <= 200) || !Number.isFinite(at)) return null;
    out.push({ lift, kg: Math.round(kg * 100) / 100, reps: Math.round(reps), at: new Date(at).toISOString() });
  }
  return out;
}

/**
 * Today's sets, whole, every time.
 *
 * The page sends the list as it now stands rather than what changed, so a
 * request sent twice or a dropped one put right leaves the same row.
 */
export async function saveToday(log: SetLog[]): Promise<void> {
  const day = today();
  const mine = (await rows()).filter((r) => r.payload?.by === "sage" && r.payload?.day === day);
  if (!log.length) { for (const r of mine) await trashRow("Event", r.id); return; }
  const s = sessionOf(log), payload = { by: "sage", type: s.title, kind: s.title, intensity: "moderate", day, log, ...s };
  const { error } = mine.length
    ? await db.from("Event").update({ payload }).eq("id", mine[0].id)
    : await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: TYPE, payload });
  if (error) throw new Error(error.message);
}
