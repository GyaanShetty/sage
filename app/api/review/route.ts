import { NextResponse } from "next/server";
import { lately } from "@/lib/lately";
import { gradeCard, generateDailyCards, readDeck } from "@/core/retention/cards";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readDeck() }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; id?: string; grade?: number; at?: string };
  if (body.action === "generate") {
    const n = await generateDailyCards().catch(() => 0);
    return NextResponse.json({ ok: true, data: { generated: n } });
  }
  if (body.id && typeof body.grade === "number") {
    const r = await gradeCard(body.id, body.grade, lately(body.at));
    return r === "saved" ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: r === "gone" ? "That card is not there any more." : "That answer was not saved." }, { status: r === "gone" ? 404 : 500 });
  }
  return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
}
