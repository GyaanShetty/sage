import { NextResponse } from "next/server";
import { readYours, saveYours } from "@/core/home/read";
import { readSpecId } from "@/core/chart";
import { pinChart } from "@/core/home/yours";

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

/** Pin a chart, or take one down. Body: { pin } or { unpin } */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { pin?: unknown; unpin?: unknown } | null, id = b?.pin ?? b?.unpin;
  if (!readSpecId(id)) return no("Which chart?", 400);
  try {
    const now = await readYours(), next = b?.pin ? pinChart(now, String(id)) : now.filter((t) => t.id !== id), saved = await saveYours(next);
    // Eight is the most that fit.
    if (b?.pin && !saved.some((t) => t.id === id)) return no("Home has eight charts on it already. Take one down first.", 409);
    return NextResponse.json({ ok: true, data: saved });
  } catch (e) { return no(e, 500); }
}
