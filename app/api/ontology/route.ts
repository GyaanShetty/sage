import { NextResponse } from "next/server";
import { readOntology } from "@/core/home/read";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** Every memory, note, source, task and logged fact as a point in time. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, data: await readOntology() }, { headers: { "cache-control": "private, max-age=60" } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 });
  }
}
