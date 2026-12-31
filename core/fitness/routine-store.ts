import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { tidyRoutines, type Item, type Routine, type Routines } from "./routines";

const TYPE = "fitness.routines";
export async function readRoutines(): Promise<Routines> {
  const { data, error } = await db.from("Event").select("payload").eq("id", TYPE).eq("userId", DEFAULT_USER_ID).limit(1);
  if (error) throw new Error(error.message);
  return tidyRoutines(data?.[0]?.payload);
}
export async function saveRoutines(raw: unknown): Promise<Routines> {
  const clean = tidyRoutines(raw);
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id: TYPE, userId: DEFAULT_USER_ID, type: TYPE, payload: { ...clean } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return clean;
}
export async function addRoutine(name: string, items: Item[]): Promise<Routine> {
  const was = await readRoutines(); if (was.list.length >= 40) throw new Error("There is room for forty routines. Delete one first.");
  const r: Routine = { id: crypto.randomUUID(), name, items };
  return (await saveRoutines({ ...was, list: [...was.list, r] })).list.at(-1)!;
}
export async function dropRoutine(id: string): Promise<void> { const was = await readRoutines(); await saveRoutines({ ...was, list: was.list.filter((r) => r.id !== id) }); }
