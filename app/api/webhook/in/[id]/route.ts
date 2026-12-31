import { after, NextResponse } from "next/server";
import { flatten, gist, type Happening } from "@/core/automation/recipe";
import { busy, runAutomation } from "@/core/automation/run";
import { opens, readAutomation } from "@/core/automation/store";
import { readUpTo } from "@/lib/body";

export const maxDuration = 60;

function parse(raw: string, type: string): unknown {
  if (type.includes("x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(raw));
  try { return JSON.parse(raw); } catch { return raw; }
}

/**
 * Another app calling one automation.
 *
 * Its own address and its own key, so giving one away gives away one thing.
 * Answers straight away and does the work after: most senders give up in ten
 * seconds and then send the whole thing again.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, k = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? new URL(req.url).searchParams.get("k") ?? "";
  const a = await readAutomation(id).catch(() => null);
  // The same answer for a wrong key and a wrong address: neither is worth guessing at.
  if (!a || !opens(id, a.trigger, k)) return NextResponse.json({ ok: false, error: "No such address" }, { status: 404 });
  if (!a.enabled) return NextResponse.json({ ok: false, error: "This automation is switched off" }, { status: 409 });
  const raw = await readUpTo(req, 64 * 1024);
  if (raw === null) return NextResponse.json({ ok: false, error: "That is more than 64 KB" }, { status: 413 });
  if (await busy(id)) return NextResponse.json({ ok: false, error: "Too many calls this hour" }, { status: 429 });
  const fields = flatten(parse(raw, req.headers.get("content-type") ?? "")), h: Happening = { id: crypto.randomUUID(), what: gist(fields), fields };
  after(() => runAutomation(a, h).then(() => undefined, () => undefined));
  return NextResponse.json({ ok: true, got: Object.keys(fields) });
}
