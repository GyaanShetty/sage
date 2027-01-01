import { NextResponse } from "next/server";
import { codeOf, tidyPack } from "@/core/fitness/pack";
import { dropPack, keepPack, lookUp, myPacks, readLabel } from "@/core/fitness/pack-store";
import { isQuotaError } from "@/infrastructure/llm";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status }), say = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** With a code, that packet. Without one, the packets you have had before. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("code");
  if (raw === null) { try { return NextResponse.json({ ok: true, data: { packs: await myPacks() } }); } catch (e) { return no(say(e), 503); } }
  const code = codeOf(raw); if (!code) return no("That isn't a barcode number. It's the 8, 12 or 13 digits under the lines.", 400);
  try { return NextResponse.json({ ok: true, data: { code, pack: await lookUp(code) } }); } catch { return no("The food database didn't answer. Try again in a moment, or fill it in from the packet.", 502); }
}

export async function PUT(req: Request) {
  const p = tidyPack(((await req.json().catch(() => null)) as { pack?: unknown } | null)?.pack); if (!p?.per) return no("A packet needs a name and its calories.", 400);
  try { return NextResponse.json({ ok: true, data: { pack: await keepPack(p) } }); } catch (e) { return no(say(e), 500); }
}

export async function DELETE(req: Request) {
  const code = codeOf(new URL(req.url).searchParams.get("code") ?? ""); if (!code) return no("Which?", 400);
  try { await dropPack(code); return NextResponse.json({ ok: true, data: { code } }); } catch (e) { return no(say(e), 500); }
}

/** The label on the back, from a photo. Nothing is kept. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { image?: unknown } | null, pic = typeof b?.image === "string" ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.image) : null;
  if (!pic) return no("Add a photo of the nutrition table.", 400);
  if (pic[2].length > 3_800_000) return no("That picture is too big to send.", 413);
  try { const got = await readLabel({ type: pic[1], data: pic[2] }); return got ? NextResponse.json({ ok: true, data: got }) : no("Couldn't read a nutrition table in that. Fill the picture with the table, in good light.", 422); }
  catch (e) { return no(say(e) === "no model" ? "Reading a label needs an AI key. Add a free Gemini one in Settings, or type the figures in." : isQuotaError(e) ? "Today's free AI quota is used up. Type the figures in instead." : "The model didn't answer. Try once more, or type the figures in.", isQuotaError(e) ? 429 : 502); }
}
