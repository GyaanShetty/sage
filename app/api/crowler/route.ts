import { NextResponse } from "next/server";
import { z } from "zod";
import { cards, CrowlerDown, digest, grade, overview, refresh, search, ticker } from "@/core/crowler/client";
import { bareSymbol, isSymbol } from "@/core/crowler";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The only way a browser reaches the crawler. Named questions, not a proxy:
 * passing a path through would put its whole surface, the write endpoints
 * included, on the internet.
 */
const answer = async (work: Promise<unknown>) => {
  try { return NextResponse.json({ ok: true, data: await work }); } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: e instanceof CrowlerDown ? 503 : 500 });
  }
};
const bad = (error: string) => NextResponse.json({ ok: false, error }, { status: 400 });

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.trim(), symbol = p.get("symbol");
  if (symbol !== null) return isSymbol(bareSymbol(symbol)) ? answer(ticker(symbol)) : bad("That is not an NSE symbol");
  if (q !== undefined) return q ? answer(search(q)) : bad("q required");
  if (p.get("view") === "learn") return answer(cards());
  return answer(overview(Number(p.get("limit")) || 12));
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("grade"), slug: z.string().min(1).max(60), score: z.number().min(0).max(5) }),
  z.object({
    action: z.literal("digest"), goal: z.string().trim().min(3).max(500),
    horizon: z.enum(["short", "medium", "long"]), risk: z.enum(["low", "medium", "high"]),
    monthly: z.number().positive().max(1e8).nullable().default(null),
  }),
]);

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid");
  const b = parsed.data;
  if (b.action === "refresh") return answer(refresh());
  if (b.action === "grade") return answer(grade(b.slug, b.score));
  return answer(digest(b));
}
