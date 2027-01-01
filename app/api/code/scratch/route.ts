import { NextResponse } from "next/server";
import { dropScrap, listScraps, saveScrap } from "@/core/coding/scratch";
import { LANGUAGES } from "@/infrastructure/exec/runner";

export const dynamic = "force-dynamic";
const run = async (f: () => Promise<unknown>) => { try { return NextResponse.json({ ok: true, data: await f() }, { headers: { "cache-control": "no-store" } }); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 }); } };
const no = (error: string) => NextResponse.json({ ok: false, error }, { status: 400 });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Bits of code that belong to no problem. */
export const GET = () => run(listScraps);
export async function PUT(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>, s = (k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");
  // The name is a row's own id, so it may not be somebody else's row.
  if (!UUID.test(s("id")) || !(s("lang") in LANGUAGES)) return no("That could not be saved.");
  return run(() => saveScrap({ id: s("id"), name: s("name"), lang: s("lang"), code: s("code"), stdin: s("stdin") }));
}
export async function DELETE(req: Request) { const id = new URL(req.url).searchParams.get("id") ?? ""; return id ? run(() => dropScrap(id)) : no("Which one?"); }
