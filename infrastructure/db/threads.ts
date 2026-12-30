import type { UIMessage } from "ai";
import { db, DEFAULT_USER_ID, ensureDefaultUser } from "./supabase";

export interface ThreadRow {
  id: string;
  title: string | null;
  updatedAt?: string;
}

export async function listThreads(): Promise<ThreadRow[]> {
  await ensureDefaultUser();
  const { data } = await db
    .from("Thread")
    .select("id, title, updatedAt")
    .eq("userId", DEFAULT_USER_ID)
    .is("archivedAt", null)
    .order("updatedAt", { ascending: false })
    .limit(50);
  return (data ?? []) as ThreadRow[];
}

export async function createThread(title = "New chat"): Promise<ThreadRow> {
  await ensureDefaultUser();
  const thread = {
    id: crypto.randomUUID(),
    userId: DEFAULT_USER_ID,
    title,
    updatedAt: new Date().toISOString(),
  };
  const { error } = await db.from("Thread").insert(thread);
  if (error) console.error("[threads] create failed:", error.message);
  return { id: thread.id, title: thread.title };
}

export async function getThread(id: string): Promise<ThreadRow | null> {
  const { data } = await db
    .from("Thread")
    .select("id, title")
    .eq("id", id)
    .eq("userId", DEFAULT_USER_ID)
    .maybeSingle();
  return (data as ThreadRow) ?? null;
}

/** Latest active thread, creating "General" on first run. */
export async function getOrCreateLatestThread(): Promise<ThreadRow> {
  const threads = await listThreads();
  if (threads.length > 0) return threads[0];
  return createThread("General");
}

/**
 * A clean transcript, without losing the conversation.
 *
 * Opening /chat used to resume the most recent thread, so closing the panel
 * and coming back showed yesterday's scrollback — the visible text never
 * refreshed. Starting fresh is safe precisely because the transcript is not
 * where SAGE remembers anything: facts are extracted into the Memory table on
 * every turn and recalled by relevance, not by thread, so a new thread knows
 * everything the old one taught it. The old threads are still listed and still
 * readable; they just stop being the thing you land in.
 *
 * An already-empty latest thread is reused rather than replaced, or every page
 * load would leave another blank thread in the list.
 */
export async function startFreshThread(): Promise<ThreadRow> {
  const threads = await listThreads();
  const latest = threads[0];
  if (latest) {
    const { count } = await db
      .from("Message")
      .select("id", { count: "exact", head: true })
      .eq("threadId", latest.id);
    if (!count) return latest;
  }
  return createThread();
}

export async function loadThreadMessages(threadId: string): Promise<UIMessage[]> {
  const { data } = await db
    .from("Message")
    .select("id, role, content, createdAt")
    .eq("threadId", threadId)
    .order("createdAt", { ascending: false })
    .limit(200);
  // The question before its answer, where both were written in the same instant.
  const at = (r: { createdAt: string; role: string }) => `${r.createdAt}${r.role === "user" ? 0 : 1}`;
  return (data ?? []).sort((a, b) => at(a).localeCompare(at(b))).map((row) => ({
    id: row.id || crypto.randomUUID(),
    role: row.role as UIMessage["role"],
    parts: row.content as UIMessage["parts"],
  }));
}

/**
 * Both halves of a turn.
 *
 * A turn can finish twice: once to ask for a yes, and again once it has it. The
 * second time the question is already there and the answer has grown, so one is
 * left as it is and the other is written over.
 */
export async function saveExchange(threadId: string, user: UIMessage, assistant: UIMessage) {
  const now = Date.now(), at = (ms: number) => new Date(now + ms).toISOString();
  const [asked, answered] = [
    await db.from("Message").upsert({ id: user.id, threadId, role: "user", content: user.parts, createdAt: at(-1) }, { onConflict: "id", ignoreDuplicates: true }),
    await db.from("Message").upsert({ id: assistant.id, threadId, role: "assistant", content: assistant.parts, createdAt: at(0) }, { onConflict: "id" }),
  ];
  const error = asked.error ?? answered.error;
  if (error) console.error("[threads] saveExchange failed:", error.message);
  await db.from("Thread").update({ updatedAt: at(0) }).eq("id", threadId);
}

export async function dropMessage(threadId: string, id: string) {
  await db.from("Message").delete().eq("threadId", threadId).eq("id", id).eq("role", "assistant");
}

export async function getThreadSummary(threadId: string): Promise<string | null> {
  const { data } = await db.from("Thread").select("summary").eq("id", threadId).maybeSingle();
  return (data?.summary as string | null) ?? null;
}

export async function setThreadSummary(threadId: string, summary: string) {
  await db.from("Thread").update({ summary }).eq("id", threadId);
}

/** Set an auto-title from the first user message if still untitled. */
export async function maybeTitleThread(threadId: string, firstUserText: string) {
  const { data } = await db.from("Thread").select("title").eq("id", threadId).maybeSingle();
  const current = data?.title as string | null | undefined;
  if (current && current !== "New chat" && current !== "General") return;
  // Named for what was asked, not for the lines it was asked about.
  const asked = firstUserText.replace(/^> .*$/gm, "").trim() || firstUserText;
  const title = asked.replace(/\s+/g, " ").trim().slice(0, 60);
  if (title) await db.from("Thread").update({ title }).eq("id", threadId);
}
