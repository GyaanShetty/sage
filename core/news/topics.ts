import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { tidyTopics } from "./page";

/** One row under a fixed id, so saving twice can't leave two lists. */
const ROW = "news.topics";

export async function readTopics(): Promise<string[]> {
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", ROW).limit(1);
  if (error) throw new Error(error.message);
  return tidyTopics((data?.[0]?.payload as { topics?: unknown } | undefined)?.topics);
}

export async function saveTopics(raw: unknown): Promise<string[]> {
  await ensureDefaultUser();
  const topics = tidyTopics(raw);
  const { error } = await db.from("Event").upsert({ id: ROW, userId: DEFAULT_USER_ID, type: ROW, payload: { topics, at: new Date().toISOString() } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return topics;
}
