import { NextResponse } from "next/server";
import { readYours, saveYours } from "@/core/home/read";

export const dynamic = "force-dynamic";

const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** The cluster on Home: which tiles, in what order, how wide. */
export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readYours() }, { headers: { "cache-control": "no-store" } }); } catch (e) { return no(e, 503); }
}

export async function PUT(req: Request) {
  const b = (await req.json().catch(() => null)) as { tiles?: unknown } | null;
  if (!Array.isArray(b?.tiles)) return no("tiles required", 400);
  try { return NextResponse.json({ ok: true, data: await saveYours(b.tiles) }); } catch (e) { return no(e, 500); }
}
