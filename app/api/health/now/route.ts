import { NextResponse } from "next/server";
import { readNow } from "@/core/health/now";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readNow() }); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
}
