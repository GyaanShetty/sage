import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { poke } from "@/core/automation/poke";
import { tzDay } from "@/lib/config";

/**
 * When a task was finished.
 *
 * The Task table does not know. It has a createdAt and a status, and nothing
 * in between — and the learning log, the Sunday review and the life report all
 * asked it for `updatedAt` anyway. PostgREST answers a filter on a column that
 * is not there with an error, the error was destructured away, and all three
 * have reported a week with nothing shipped every week since.
 *
 * So finishing is recorded where everything else that happens is recorded: as
 * an Event. One per task per day, with an id built from both, so ticking the
 * same thing twice is one completion and un-ticking it takes it back.
 */

const TYPE = "task.done";
const idFor = (taskId: string, day = tzDay()) => `${TYPE}.${taskId}.${day}`;

export async function logTaskDone(task: { id: string; title: string }, at = new Date()): Promise<void> {
  const { error } = await db.from("Event").upsert(
    { id: idFor(task.id, tzDay(at)), userId: DEFAULT_USER_ID, type: TYPE, payload: { taskId: task.id, title: task.title }, createdAt: at.toISOString() },
    { onConflict: "id", ignoreDuplicates: true },
  );
  // The task itself is already done by now. Losing the note about when must
  // not turn into an error on the tap that finished it.
  if (error) console.error("[tasks] completion not logged:", error.message);
  else poke("task_done");
}

/** It was a mis-tap: today's completion never happened. */
export async function unlogTaskDone(taskId: string, at = new Date()): Promise<void> {
  await db.from("Event").delete().eq("id", idFor(taskId, tzDay(at))).eq("userId", DEFAULT_USER_ID);
}

/** Titles finished since then, newest first. */
export async function shippedSince(sinceIso: string, limit = 50): Promise<string[]> {
  const { data, error } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", TYPE).gte("createdAt", sinceIso)
    .order("createdAt", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => (r.payload as { title?: string })?.title ?? "").filter(Boolean);
}
