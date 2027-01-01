import { NextResponse } from "next/server";
import { listAttempts } from "@/core/coding/coach";
import { solvedOf } from "@/core/code/path";

export const dynamic = "force-dynamic";
/** What has been solved here, and when each is worth doing again. */
export async function GET() {
  return NextResponse.json({ ok: true, data: solvedOf(await listAttempts(undefined, 1000)) }, { headers: { "cache-control": "no-store" } });
}
