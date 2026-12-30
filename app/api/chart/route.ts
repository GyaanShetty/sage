import { NextResponse } from "next/server";
import { readSpecId, tidySpec } from "@/core/chart";
import { readChart } from "@/core/chart/read";

export const dynamic = "force-dynamic";

/** The figures behind a chart, by its name or by its parts. No model is asked. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, spec = q.has("id") ? readSpecId(q.get("id")) : tidySpec(Object.fromEntries(q));
  if (!spec) return NextResponse.json({ ok: false, error: "There is no record of that." }, { status: 400 });
  try { return NextResponse.json({ ok: true, data: await readChart(spec) }, { headers: { "cache-control": "no-store" } }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
}
