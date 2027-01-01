import { NextResponse } from "next/server";
import type { Doc } from "@/core/brain/md";
import { saveNote } from "@/core/brain/store";
import { trashRow } from "@/core/ops/trash";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await db.from("Note").select("id, kind, title, content, updatedAt, journalDate").eq("id", id).eq("userId", DEFAULT_USER_ID).maybeSingle();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 503 });
  return data ? NextResponse.json({ ok: true, data }, { headers: { "cache-control": "no-store" } }) : NextResponse.json({ ok: false, error: "That note is gone." }, { status: 404 });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const update: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (typeof body.title === "string") update.title = body.title.slice(0, 120);
  const doc = (v: unknown) => (v && typeof v === "object" ? (v as Doc) : undefined);
  // An editor says what it started from, so that two of them can't write over each other.
  if (doc(body.content) && (typeof body.from === "string" || body.was !== undefined)) {
    try {
      const r = await saveNote(id, doc(body.content)!, typeof body.from === "string" ? body.from : undefined, body.was === null ? null : doc(body.was));
      if (r === "gone") return NextResponse.json({ ok: false, error: "That note is gone." }, { status: 404 });
      if (r === "base") return NextResponse.json({ ok: false, need: "was" }, { status: 409 });
      return NextResponse.json({ ok: true, ...(r.joined ? { data: { content: r.content } } : {}) });
    } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
  }
  if (body.content && typeof body.content === "object") update.content = body.content;

  const { error } = await db
    .from("Note")
    .update(update)
    .eq("id", id)
    .eq("userId", DEFAULT_USER_ID);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Copied to the trash first, so a mis-tap on a phone is recoverable for
  // thirty days rather than final.
  try {
    await trashRow("Note", id);
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
