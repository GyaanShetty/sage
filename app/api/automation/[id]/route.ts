import { NextResponse } from "next/server";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { sample } from "@/core/automation/recipe";
import { runAutomation } from "@/core/automation/run";
import { editAutomation, readAutomation } from "@/core/automation/store";

export const maxDuration = 60;

/** Flips the switch, saves an edit, or replaces its address. Only what changed is sent. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await editAutomation((await params).id, await req.json().catch(() => null)).catch(() => ({ ok: false, error: "That did not save. Try it again." }));
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { error } = await db.from("Automation").delete().eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Run it now. One that waits for something is given a made-up example of it. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await readAutomation((await params).id).catch(() => null);
  if (!a) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  try {
    const report = await runAutomation(a, a.trigger.type === "event" || a.trigger.type === "hook" ? sample(a.trigger) : undefined);
    return NextResponse.json({ ok: true, data: { report } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Run failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
