import { NextResponse } from "next/server";
import { createThread, getThread, loadThreadMessages } from "@/infrastructure/db/threads";

export const dynamic = "force-dynamic";

/** One chat with what was said in it. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id"), thread = id ? await getThread(id) : null;
  if (!thread) return NextResponse.json({ ok: false, error: "No such chat" }, { status: 404 });
  return NextResponse.json({ ok: true, data: { ...thread, messages: await loadThreadMessages(thread.id) } });
}

export async function POST() {
  const thread = await createThread();
  return NextResponse.json({ ok: true, data: thread });
}
