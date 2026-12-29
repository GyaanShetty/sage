import { NextResponse } from "next/server";
import { listBoards, listDrawn, createBoard, deleteBoard } from "@/core/board/store";
import { startBoard } from "@/core/board/starts";

/** The board index: list, create, delete. One board's contents live at [id]. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const drawn = Number(new URL(req.url).searchParams.get("drawn"));
  if (drawn > 0) return NextResponse.json({ ok: true, data: (await listDrawn()).slice(0, Math.min(12, drawn)) });
  return NextResponse.json({ ok: true, data: await listBoards() });
}

export async function POST(req: Request) {
  const { title, start } = (await req.json().catch(() => ({}))) as { title?: string; start?: string };
  const doc = await createBoard(startBoard(title ?? "", start ?? "blank"));
  if (!doc) return NextResponse.json({ ok: false, error: "Could not create the board." }, { status: 500 });
  return NextResponse.json({ ok: true, data: doc });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Missing id." }, { status: 400 });
  return NextResponse.json({ ok: await deleteBoard(id) });
}
