import { NextResponse } from "next/server";
import { draftFrom } from "@/core/automation/draft";
import { listLinks } from "@/core/connect/store";

export const maxDuration = 45;

/** One sentence in, one automation out to look over. Nothing is saved. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { said?: unknown } | null, said = typeof b?.said === "string" ? b.said.trim() : "";
  if (said.length < 4) return NextResponse.json({ ok: false, error: "Say what should happen, and when." }, { status: 400 });
  const r = await draftFrom(said, await listLinks().catch(() => []));
  return r.ok ? NextResponse.json({ ok: true, data: r.recipe, missing: r.missing }) : NextResponse.json(r, { status: 422 });
}
