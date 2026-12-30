import { NextResponse } from "next/server";
import { planDay } from "@/core/day/plan-read";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

/** A plan for what is loose. Nothing is saved here: accepting it sets each task's time. */
export async function POST() {
  try { return NextResponse.json({ ok: true, data: await planDay() }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
}
