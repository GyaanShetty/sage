import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { trashRow } from "@/core/ops/trash";
import { today } from "./store";
import { normaliseWorkout } from "./store";
import { mergeSets } from "@/core/offline";
import { MUSCLE_NAMES, sessionOf, type Exercise, type Muscle, type Session, type SetKind, type SetLog } from "./lift";

const TYPE = "health.workout";
type Bag = Record<string, unknown>;
const muscle = (v: unknown): Muscle | undefined => (typeof v === "string" && Object.hasOwn(MUSCLE_NAMES, v) ? (v as Muscle) : undefined);

export function sessionFrom(id: string, p: Bag, createdAt: string): Session {
  const w = normaliseWorkout(id, p, createdAt);
  const exercises = (Array.isArray(p.exercises) ? p.exercises : [])
    .map((e: Bag): Exercise => ({ name: String(e?.name ?? ""), sets: Math.max(1, Number(e?.sets) || 1), topSetKg: Number(e?.topSetKg) || null, ...(muscle(e?.on) ? { on: muscle(e.on) } : {}) })).filter((e) => e.name);
  const said = (k: string) => (typeof p[k] === "string" && p[k] ? { [k]: p[k] as string } : {});
  return { id, day: w.day, title: w.type, minutes: w.minutes, source: w.source, exercises, ...(p.by === "sage" && Array.isArray(p.log) ? { log: p.log as SetLog[], ...said("name"), ...said("note"), ...said("start") } : w.type === "Joints" ? said("note") : {}) };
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
    if (!lift || !(kg >= 0 && kg <= 600) || !(reps >= 1 && reps <= (x?.secs === true ? 3600 : 200)) || !Number.isFinite(at)) return null;
    out.push({ lift, kg: Math.round(kg * 100) / 100, reps: Math.round(reps), at: new Date(at).toISOString(), ...(["w", "d", "f"].includes(x?.kind as string) ? { kind: x.kind as SetKind } : {}), ...(x?.secs === true ? { secs: true as const } : {}), ...(muscle(x?.on) ? { on: muscle(x.on) } : {}) });
  }
  return out;
}

export interface More { name?: string; note?: string; start?: string }
/** What goes with the sets. Something not sent is left as it was; an empty one takes it off. */
export function tidyMore(v: unknown): More {
  const b = (v ?? {}) as Bag, out: More = {}, start = Date.parse(String(b.start));
  if (typeof b.name === "string") out.name = b.name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (typeof b.note === "string") out.note = b.note.trim().slice(0, 600);
  if (Number.isFinite(start)) out.start = new Date(start).toISOString();
  return out;
}
/** A day you could have trained on: today, or one in the last year or so. */
export function trainedOn(v: unknown, now = today()): string | null {
  if (v === undefined) return now;
  const d = typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(`${v}T00:00:00Z`) : NaN;
  return Number.isFinite(d) && new Date(d).toISOString().slice(0, 10) === v && (v as string) <= now && Date.parse(`${now}T00:00:00Z`) - d < 400 * 86_400_000 ? (v as string) : null;
}

/**
 * One day's sets, whole, every time.
 *
 * The page sends the list as it now stands rather than what changed, so a
 * request sent twice or a dropped one put right leaves the same row.
 */
export async function saveDay(day: string, sent: SetLog[], more: More = {}, had?: string[]): Promise<void> {
  const { data, error: bad } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE).eq("payload->>by", "sage").eq("payload->>day", day).order("createdAt").limit(5);
  if (bad) throw new Error(bad.message);
  const mine = (data ?? []) as { id: string; payload: Bag }[];
  // Sets that waited on one device go in beside what another has added since.
  const log = had ? mergeSets(sent, had, tidyLog(mine[0]?.payload.log) ?? []) : sent;
  if (!log.length) { for (const r of mine) await trashRow("Event", r.id); return; }
  const with_ = { ...tidyMore(mine[0]?.payload), ...more }, s = sessionOf(log, with_), payload = { by: "sage", type: s.title, kind: s.title, intensity: "moderate", day, log, ...with_, ...s };
  const { error } = mine.length
    ? await db.from("Event").update({ payload }).eq("id", mine[0].id)
    : await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: TYPE, payload });
  if (error) throw new Error(error.message);
}
