import { NextResponse } from "next/server";
import { dropItem, findFund, history, readRegister, saveItem, settle, unlisted } from "@/core/assets/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const no = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET(req: Request) {
  const fund = new URL(req.url).searchParams.get("fund")?.trim();
  try {
    if (fund !== undefined) return NextResponse.json({ ok: true, data: fund.length > 2 ? await findFund(fund) : [] });
    const register = await readRegister();
    const [past, spotted] = await Promise.all([history(), unlisted(register.items)]);
    return NextResponse.json({ ok: true, data: { register, history: past, spotted } });
  } catch (e) { return no(e); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return no("Invalid", 400);
  try {
    if (b.action === "settle") return NextResponse.json({ ok: true, data: { said: await settle(String(b.id)) } });
    return NextResponse.json({ ok: true, data: { id: await saveItem(b) } });
  } catch (e) { return no(e, 422); }
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return no("id required", 400);
  try { return NextResponse.json({ ok: await dropItem(id) }); } catch (e) { return no(e); }
}
