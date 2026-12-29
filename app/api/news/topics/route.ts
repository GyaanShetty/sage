import { NextResponse } from "next/server";
import { readTopics, saveTopics } from "@/core/news/topics";

export const dynamic = "force-dynamic";

const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** What he follows in the papers. */
export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readTopics() }, { headers: { "cache-control": "no-store" } }); } catch (e) { return no(e, 503); }
}

export async function PUT(req: Request) {
  const b = (await req.json().catch(() => null)) as { topics?: unknown } | null;
  if (!Array.isArray(b?.topics)) return no("topics required", 400);
  try { return NextResponse.json({ ok: true, data: await saveTopics(b.topics) }); } catch (e) { return no(e, 500); }
}
