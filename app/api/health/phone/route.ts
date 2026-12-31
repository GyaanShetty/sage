import { NextResponse } from "next/server";
import { lastHeard, linkKey, renewLink, type Link } from "@/core/health/links";

export const dynamic = "force-dynamic";
const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
/** The phone's private address, and when it last said anything. */
export async function GET() {
  try { const [key, heard] = await Promise.all([linkKey("phone"), lastHeard()]); return NextResponse.json({ ok: true, data: { path: key ? `/api/webhook/health?k=${key}` : null, heard } }, { headers: { "cache-control": "no-store" } }); } catch (e) { return no(e, 503); }
}
/** A new key, which stops the old one. */
export async function POST(req: Request) {
  const what = ((await req.json().catch(() => null)) as { renew?: unknown } | null)?.renew;
  if (what !== "phone" && what !== "glance") return no("Which one?", 400);
  try { await renewLink(what as Link); return NextResponse.json({ ok: true }); } catch (e) { return no(e, 500); }
}
