import { NextResponse } from "next/server";
import { readMorning, saveRun, saveSetup } from "@/core/morning/store";

export const dynamic = "force-dynamic";
const run = async (f: () => Promise<unknown>) => { try { return NextResponse.json({ ok: true, data: await f() }, { headers: { "cache-control": "no-store" } }); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); } };

/** The morning as he set it up, and how far through it he is. */
export const GET = () => run(() => readMorning());
export const PUT = async (req: Request) => { const b = (await req.json().catch(() => null)) as { steps?: unknown } | null; return run(() => saveSetup(b?.steps)); };
export const POST = async (req: Request) => { const b = await req.json().catch(() => null); return run(() => saveRun(b)); };
