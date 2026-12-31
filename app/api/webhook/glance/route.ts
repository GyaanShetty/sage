import { NextResponse } from "next/server";
import { linkOpens } from "@/core/health/links";
import { aDrink, drink } from "@/core/health/now";
import { glance } from "@/core/widget/glance";
import { readUpTo } from "@/lib/body";

/**
 * Today at a glance, for the phone's widget and the browser extension.
 *
 * They hold a key of their own that opens this and nothing else: it can read
 * these few figures, add a drink and add a task.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, headers: { "cache-control": "no-store" } });
const now = async () => NextResponse.json({ ok: true, data: await glance() }, { headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  if (!(await linkOpens("glance", req).catch(() => false))) return no("unauthorized", 401);
  try { return await now(); } catch (e) { return no((e as Error).message, 503); }
}
export async function POST(req: Request) {
  if (!(await linkOpens("glance", req).catch(() => false))) return no("unauthorized", 401);
  let b: { ml?: unknown; task?: unknown } | null = null;
  try { b = JSON.parse((await readUpTo(req, 4000)) ?? ""); } catch { /* said below */ }
  const ml = aDrink(b?.ml), task = typeof b?.task === "string" ? b.task.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  if (!ml && !task) return no("Send a drink in ml, or a task.", 400);
  try {
    if (ml) await drink(ml);
    if (task) {
      // The same way in as a task typed in SAGE, so it reaches TickTick too.
      const { POST: add } = await import("@/app/api/task/route"), r = await add(new Request("http://sage/api/task", { method: "POST", body: JSON.stringify({ title: task }) }));
      if (!r.ok) return no("The task did not save.", 500);
    }
    return await now();
  } catch (e) { return no((e as Error).message, 500); }
}
