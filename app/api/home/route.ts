import { NextResponse } from "next/server";
import { readHome, saveLayout } from "@/core/home/read";

export const dynamic = "force-dynamic";

/** What the home screen opens on: tasks, today in counts, and the arrangement. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, data: await readHome() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 });
  }
}

/** Save the arrangement. Body: { layout } */
export async function PUT(req: Request) {
  const body = (await req.json().catch(() => null)) as { layout?: unknown } | null;
  if (!Array.isArray(body?.layout)) return NextResponse.json({ ok: false, error: "layout required" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, data: await saveLayout(body.layout) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
