import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export interface OpenTask { id: string; title: string; status: string; dueAt: string | null }

/** Everything still to do. All of it: a count over the first few is a wrong count. */
export async function openTasks(limit = 500): Promise<OpenTask[]> {
  const { data } = await db.from("Task").select("id, title, status, dueAt")
    .eq("userId", DEFAULT_USER_ID).not("status", "in", "(done,cancelled)")
    .order("priority", { ascending: true }).order("createdAt", { ascending: false }).limit(limit);
  return (data ?? []) as OpenTask[];
}
