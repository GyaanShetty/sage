import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { docText } from "@/lib/doc-text";

export interface FoundNote { id: string; title: string; kind: string; text: string; at: string }

/**
 * Notes that mention something, in the title or the body.
 *
 * Matched here and not in SQL: the body is a JSON document, and Postgres has no
 * text match for one. Asking for it is an error, not an empty answer, which is
 * how this went unnoticed.
 */
export async function findNotes(hit: (text: string) => boolean, limit = 6): Promise<FoundNote[]> {
  const { data, error } = await db.from("Note").select("id, title, kind, content, createdAt")
    .eq("userId", DEFAULT_USER_ID).order("updatedAt", { ascending: false }).limit(400);
  if (error) { console.warn("[notes] search failed:", error.message); return []; }
  return (data ?? [])
    .map((n) => ({ id: n.id as string, title: (n.title as string) || "Untitled", kind: n.kind as string, text: docText(n.content), at: n.createdAt as string }))
    .filter((n) => hit(`${n.title}\n${n.text}`.toLowerCase()))
    .slice(0, limit);
}

export const noteHref = (id: string) => `/workspace?note=${id}`;
