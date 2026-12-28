import { NextResponse } from "next/server";
import { SIDES, type Side } from "@/core/upkeep";
import { dropThing, listThings, saveThing, setMark } from "@/core/upkeep/store";

export const dynamic = "force-dynamic";

const no = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
const sideOf = (req: Request): Side | null => { const s = new URL(req.url).searchParams.get("side") as Side; return SIDES.includes(s) ? s : null; };

export async function GET(req: Request) {
  const side = sideOf(req);
  if (!side) return no("people or house?", 400);
  try { return NextResponse.json({ ok: true, data: await listThings(side) }); } catch (e) { return no(e, 503); }
}

export async function POST(req: Request) {
  const side = sideOf(req), b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!side || !b) return no("Invalid", 400);
  try {
    if (b.action === "mark") {
      if (typeof b.id !== "string") return no("id required", 400);
      await setMark(side, b.id, b.on !== false, typeof b.day === "string" ? b.day : undefined, typeof b.how === "string" ? b.how.slice(0, 40) : undefined);
    } else await saveThing(side, b);
    return NextResponse.json({ ok: true, data: await listThings(side) });
  } catch (e) { return no(e, 422); }
}

export async function DELETE(req: Request) {
  const side = sideOf(req), id = new URL(req.url).searchParams.get("id");
  if (!side || !id) return no("id required", 400);
  try {
    if (!(await dropThing(id))) return no("That is no longer here.", 404);
    return NextResponse.json({ ok: true, data: await listThings(side) });
  } catch (e) { return no(e); }
}
