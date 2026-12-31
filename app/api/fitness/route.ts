import { NextResponse } from "next/server";
import { readFood } from "@/core/fitness/food";
import { tidyFood } from "@/core/fitness/profile";
import { eat, estimate, spit, readFit, saveFood, saveProfile } from "@/core/fitness/store";
import { isQuotaError } from "@/infrastructure/llm";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });
const say = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readFit() }); } catch (e) { return no(say(e), 503); }
}

/** Something about you, or today's food as it now stands. */
export async function PUT(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const obj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  try {
    if (Array.isArray(b?.food)) return NextResponse.json({ ok: true, data: { items: await saveFood(tidyFood(b.food)) } });
    if (b && (obj(b.facts) || obj(b.setup) || typeof b.eats === "string")) return NextResponse.json({ ok: true, data: { profile: await saveProfile({ ...(obj(b.facts) ? { facts: b.facts } : {}), ...(obj(b.setup) ? { setup: b.setup } : {}), ...(typeof b.eats === "string" ? { eats: b.eats } : {}) }) } });
    return no("Nothing there to save", 400);
  } catch (e) { return no(say(e), 500); }
}

/** Take things off today's list, by the ids they were given. */
export async function DELETE(req: Request) {
  const ids = (new URL(req.url).searchParams.get("food") ?? "").split(".").filter((x) => /^[\w-]{4,40}$/.test(x)).slice(0, 40);
  if (!ids.length) return no("Which?", 400);
  try { return NextResponse.json({ ok: true, data: { items: await spit(ids) } }); } catch (e) { return no(say(e), 500); }
}

/** `ate` goes on today's list. `weigh` only works it out and gives it back. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { ate?: unknown; weigh?: unknown; image?: unknown } | null;
  const words = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 400) : "");
  const pic = typeof b?.image === "string" ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.image) : null;
  if (pic && pic[2].length > 3_800_000) return no("That picture is too big to send.", 413);
  try {
    if (words(b?.ate)) { const r = await eat(words(b!.ate)); return r.added.length ? NextResponse.json({ ok: true, data: r }) : no(`Couldn't work out ${r.missed.join(", ") || "that"}. Say it with an amount, like 2 roti or 150 g paneer.`, 422); }
    if (!words(b?.weigh) && !pic) return no("Say what it was, or add a photo.", 400);
    const text = words(b?.weigh), byTable = pic ? null : readFood(text);
    if (byTable && !byTable.unknown.length) return NextResponse.json({ ok: true, data: { got: byTable.got } });
    const got = [...(byTable?.got ?? []), ...(await estimate(byTable ? byTable.unknown.join(", ") : text, pic ? { type: pic[1], data: pic[2] } : undefined))];
    return got.length ? NextResponse.json({ ok: true, data: { got } }) : no(pic ? "Couldn't see any food in that." : "That doesn't look like food.", 422);
  } catch (e) {
    return no(say(e) === "no model" ? "That isn't in the food table, and working it out needs an AI key. Add a free Gemini one in Settings." : isQuotaError(e) ? "That isn't in the food table, and today's free AI quota is used up. Try a food from the list below." : "That isn't in the food table and the model didn't answer. Try once more.", isQuotaError(e) ? 429 : 502);
  }
}
