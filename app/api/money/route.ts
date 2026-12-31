import { NextResponse } from "next/server";
import { addIncome, dropIncome, logGap, moveMoney, readPurse, setBalance, setMain } from "@/core/money/store";

export const dynamic = "force-dynamic";

const no = (e: unknown, status = 422) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readPurse() }); } catch (e) { return no(e, 500); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return no("Invalid", 400);
  try {
    switch (b.action) {
      case "balance": return NextResponse.json({ ok: true, data: await setBalance(b) });
      case "in": return NextResponse.json({ ok: true, data: await addIncome(b) });
      case "gap": return NextResponse.json({ ok: true, data: { id: await logGap(b.amount, b.account, b.at) } });
      case "move": return NextResponse.json({ ok: true, data: { said: await moveMoney(b) } });
      case "main": return NextResponse.json({ ok: true, data: { said: await setMain(b.id) } });
      default: return no("There is nothing like that to do.", 400);
    }
  } catch (e) { return no(e); }
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return no("id required", 400);
  try { return NextResponse.json({ ok: await dropIncome(id) }); } catch (e) { return no(e, 500); }
}
