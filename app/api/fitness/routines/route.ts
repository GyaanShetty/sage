import { NextResponse } from "next/server";
import { dropRoutine, readRoutines, saveRoutines } from "@/core/fitness/routine-store";
import { readUpTo } from "@/lib/body";

export const dynamic = "force-dynamic";
const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
export async function GET() { try { return NextResponse.json({ ok: true, data: await readRoutines() }); } catch (e) { return no(e, 503); } }
/** All of them, as they now stand. */
export async function PUT(req: Request) {
  const text = await readUpTo(req, 500_000); let b: { list?: unknown } | null = null;
  try { b = JSON.parse(text ?? ""); } catch { /* said below */ }
  if (!Array.isArray(b?.list)) return no("That is not a list of routines", 400);
  try { return NextResponse.json({ ok: true, data: await saveRoutines(b) }); } catch (e) { return no(e, 500); }
}
/** One of them, by its id. */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? ""; if (!/^[\w-]{4,40}$/.test(id)) return no("Which?", 400);
  try { await dropRoutine(id); return NextResponse.json({ ok: true }); } catch (e) { return no(e, 500); }
}
