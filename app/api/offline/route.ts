import { NextResponse } from "next/server";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
/** Under what one answer may carry. */
const ROOM = 3_000_000, PAGE = 120;

/** The notes changed since then, whole and oldest first, for a device to keep. `next` is where to go on from. */
export async function GET(req: Request) {
  const since = Date.parse(new URL(req.url).searchParams.get("since") ?? "") || 0;
  const { data, error } = await db.from("Note").select("id, kind, title, content, updatedAt, journalDate").eq("userId", DEFAULT_USER_ID).gt("updatedAt", new Date(since).toISOString()).order("updatedAt").limit(PAGE);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 503 });
  const rows = data ?? [], notes: typeof rows = []; let size = 0;
  for (const n of rows) { size += JSON.stringify(n.content).length; if (notes.length && size > ROOM) break; notes.push(n); }
  const last = notes.at(-1)?.updatedAt as string | undefined;
  return NextResponse.json({ ok: true, data: { notes, next: last ? (/Z|[+-]\d\d:?\d\d$/.test(last) ? last : `${last}Z`) : null, more: notes.length < rows.length || rows.length === PAGE } }, { headers: { "cache-control": "no-store" } });
}
