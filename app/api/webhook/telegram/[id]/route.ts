import { after, NextResponse } from "next/server";
import { hear, type Update } from "@/core/connect/store";
import { readUpTo } from "@/lib/body";

export const maxDuration = 60;

/** A message to the bot. Telegram proves itself with the secret it was given, and only one chat is answered. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = await readUpTo(req, 64 * 1024);
  let u: Update | null = null;
  try { u = JSON.parse(raw ?? "") as Update; } catch { /* not from Telegram */ }
  if (!u) return NextResponse.json({ ok: false }, { status: 400 });
  const heard = await hear((await params).id, req.headers.get("x-telegram-bot-api-secret-token") ?? "", u).catch(() => null);
  if (heard?.kind === "no") return NextResponse.json({ ok: false }, { status: 401 });
  // Anything else is a 200, or Telegram keeps sending it for a day.
  if (heard?.kind === "paired") after(() => heard.say("That's us connected. Ask me anything, or tell me what to write down."));
  if (heard?.kind === "said") after(async () => {
    if (!heard.text) return heard.say("I can only read words here for now.");
    await heard.typing();
    try { const { runVoiceTurn } = await import("@/core/voice/turn"); await heard.say((await runVoiceTurn(heard.text)) || "Done."); }
    catch { await heard.say("Something went wrong on my side. Try that again in a minute."); }
  });
  return NextResponse.json({ ok: true });
}
