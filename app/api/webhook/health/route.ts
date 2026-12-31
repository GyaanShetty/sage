import { NextResponse } from "next/server";
import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { linkOpens, takePhone } from "@/core/health/links";
import { readUpTo } from "@/lib/body";
import { machineAuth } from "@/lib/security";

/**
 * Where a phone sends health figures.
 *
 * With the private address from the Health page (?k=), whatever is posted is
 * read as that day's totals so far and kept as one row a day, so it can be
 * sent every hour. core/health/phone.ts says which apps' formats it knows.
 *
 * The older way in still works: ?key=CRON_SECRET or the same as a Bearer
 * header. Each of those posts is a row of its own and its water adds up, as
 * the shortcuts already built on it expect.
 */
export const maxDuration = 30;
export async function POST(req: Request) {
  // Someone who brought the phone's key is judged on that key and on nothing else.
  const machine = !new URL(req.url).searchParams.has("k") && machineAuth(req);
  if (!machine && !(await linkOpens("phone", req).catch(() => false))) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  const text = await readUpTo(req, 4_000_000);
  if (text === null) return NextResponse.json({ ok: false, error: "That is too much at once. Send fewer days." }, { status: 413 });
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(text) as Record<string, unknown>; } catch { return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 }); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return NextResponse.json({ ok: false, error: "invalid JSON" }, { status: 400 });

  if (!machine) {
    // An app trying the address out sends no figures and wants to hear that it worked.
    try { const got = await takePhone(payload); return NextResponse.json({ ok: true, ...got, ...(got.days ? {} : { note: "It got here, but there was nothing in it I can read." }) }); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
  }
  await ensureDefaultUser();
  const { error } = await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: "health.report", payload });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
