import type { JSONContent } from "@tiptap/react";

/** Saves still on their way, so a note opened again straight after is not read as it was before them. */
export const going = new Map<string, Promise<unknown>>();

export interface Note { id: string; kind: string; title: string; content: JSONContent; updatedAt: string; journalDate: string | null }

export async function readNote(id: string): Promise<Note | null> {
  await going.get(id);
  const j = await fetch(`/api/note/${encodeURIComponent(id)}`).then((r) => r.json()).catch(() => null);
  return j?.ok ? j.data : null;
}
