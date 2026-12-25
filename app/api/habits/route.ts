import { NextResponse } from "next/server";
import { z } from "zod";
import { addHabit, archiveHabit, listHabits, setTick } from "@/core/habits/store";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), name: z.string().trim().min(1).max(60), perWeek: z.number().int().min(1).max(7).default(7) }),
  z.object({ action: z.literal("tick"), id: z.string().min(1), on: z.boolean(), day: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), name: z.string().optional() }),
  z.object({ action: z.literal("archive"), id: z.string().min(1) }),
]);

const fail = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: (e as Error).message }, { status });

export async function GET() {
  try { return NextResponse.json({ ok: true, data: await listHabits() }); } catch (e) { return fail(e, 503); }
}

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Invalid" }, { status: 400 });
  const b = parsed.data;
  try {
    if (b.action === "add") await addHabit(b.name, b.perWeek);
    else if (b.action === "tick") await setTick(b.id, b.on, b.day, b.name);
    else await archiveHabit(b.id);
    return NextResponse.json({ ok: true, data: await listHabits() });
  } catch (e) { return fail(e); }
}
