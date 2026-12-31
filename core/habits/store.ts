import { poke } from "@/core/automation/poke";
import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { tzDay } from "@/lib/config";
import { addDays, assess, clampTarget, type Habit, type HabitState, type Tick } from "./index";

const DEF = "habit.def";
const TICK = "habit.tick";
const DAY = /^\d{4}-\d\d-\d\d$/;
const tickId = (habitId: string, day: string) => `${TICK}.${habitId}.${day}`;

export async function listHabits(today = tzDay()): Promise<HabitState[]> {
  const [defs, ticks] = await Promise.all([
    db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", DEF)
      .order("createdAt", { ascending: true }).limit(100),
    // By the day it is for, not the day it was tapped: yesterday can be
    // filled in this morning.
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", TICK)
      .gte("payload->>day", addDays(today, -400)).order("payload->>day", { ascending: false }).limit(1000),
  ]);
  const broken = defs.error ?? ticks.error;
  if (broken) throw new Error(broken.message);
  const marks = (ticks.data ?? []).map((t) => t.payload as Tick);
  return (defs.data ?? [])
    .map((d): Habit => {
      const p = d.payload as { name?: string; perWeek?: number; archived?: boolean };
      return { id: d.id as string, name: p.name ?? "Habit", perWeek: clampTarget(p.perWeek), createdAt: String(d.createdAt), archived: p.archived === true };
    })
    .filter((h) => !h.archived)
    .map((h) => assess(h, marks, today));
}

export async function addHabit(name: string, perWeek: unknown): Promise<string> {
  await ensureDefaultUser();
  const id = crypto.randomUUID();
  const { error } = await db.from("Event").insert({
    id, userId: DEFAULT_USER_ID, type: DEF, payload: { name: name.trim().slice(0, 60), perWeek: clampTarget(perWeek) },
  });
  if (error) throw new Error(error.message);
  return id;
}

/** Set, not toggle: a double tap on a slow connection must not undo itself. */
export async function setTick(habitId: string, on: boolean, day = tzDay(), name?: string): Promise<void> {
  if (!DAY.test(day) || day > tzDay()) throw new Error("That day has not happened yet");
  const id = tickId(habitId, day);
  const { error } = on
    ? await db.from("Event").upsert({ id, userId: DEFAULT_USER_ID, type: TICK, payload: { habitId, day, habit: name } }, { onConflict: "id", ignoreDuplicates: true })
    : await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (error) throw new Error(error.message);
  if (on) poke("habit");
}

/** Put away, with its history intact. */
export async function archiveHabit(id: string): Promise<void> {
  const { data, error } = await db.from("Event").select("payload").eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", DEF).maybeSingle();
  if (error || !data) throw new Error(error?.message ?? "No such habit");
  const { error: failed } = await db.from("Event").update({ payload: { ...(data.payload as object), archived: true } })
    .eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (failed) throw new Error(failed.message);
}
