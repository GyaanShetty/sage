import { NextResponse } from "next/server";
import { addAutomation } from "@/core/automation/store";

export async function POST(req: Request) {
  const r = await addAutomation(await req.json().catch(() => null));
  return r.ok ? NextResponse.json({ ok: true, data: { id: r.id, ...r.recipe } }) : NextResponse.json(r, { status: 400 });
}
