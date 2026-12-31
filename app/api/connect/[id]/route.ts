import { NextResponse } from "next/server";
import { leave, sendTo } from "@/core/connect/store";

export const maxDuration = 30;
type P = { params: Promise<{ id: string }> };

/** Send a hello, to see it arrive. */
export async function POST(_req: Request, { params }: P) {
  const r = await sendTo((await params).id, { text: "Hello from SAGE. This connection works.", event: "test" }).catch(() => ({ ok: false as const, error: "Couldn't send just now." }));
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}

export async function DELETE(_req: Request, { params }: P) {
  try { await leave((await params).id); return NextResponse.json({ ok: true }); }
  catch { return NextResponse.json({ ok: false, error: "Couldn't disconnect it." }, { status: 500 }); }
}
