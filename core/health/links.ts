import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { keyStorageAvailable, sign } from "@/core/ops/keys";
import { timingSafeEqual } from "@/lib/security";
import { dayKey, today } from "./store";
import { joinDay, readPhone, SAYS, type Metric, type PhoneDay } from "./phone";

/**
 * Two private keys, for things that aren't a signed-in browser.
 *
 * `phone` can only write health figures. `glance` can read today at a glance,
 * and add a drink or a task. Each has a number that goes up to kill the old
 * key, and neither is the server's own secret.
 */
export type Link = "phone" | "glance";
const TYPE = "health.links", REPORT = "health.report";
async function counts(): Promise<Record<Link, number>> {
  const { data, error } = await db.from("Event").select("payload").eq("id", TYPE).eq("userId", DEFAULT_USER_ID).limit(1);
  if (error) throw new Error(error.message);
  const p = (data?.[0]?.payload ?? {}) as Record<string, unknown>;
  return { phone: Number(p.phone) || 1, glance: Number(p.glance) || 1 };
}
const keyFor = (l: Link, n: number) => sign(`link:${l}:${n}`);
export async function linkKey(l: Link): Promise<string | null> { return keyStorageAvailable() ? keyFor(l, (await counts())[l]) : null; }
export async function renewLink(l: Link): Promise<void> {
  const n = await counts(); await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id: TYPE, userId: DEFAULT_USER_ID, type: TYPE, payload: { ...n, [l]: n[l] + 1 } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}
/** The key comes in a header where the caller can send one, and in the address where it can't. */
export async function linkOpens(l: Link, req: Request): Promise<boolean> {
  const k = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || new URL(req.url).searchParams.get("k") || "";
  return k.length === 32 && keyStorageAvailable() && timingSafeEqual(k, keyFor(l, (await counts())[l]));
}

const rowId = (day: string) => `health.phone:${day}`;
/** One row to a day, so sending the same day twice changes nothing. */
export async function takePhone(raw: unknown): Promise<{ days: number; read: string[] }> {
  const { days, grows } = readPhone(raw, today(), (iso) => dayKey(new Date(iso))), keys = Object.keys(days).sort().slice(-400);
  if (!keys.length) return { days: 0, read: [] };
  await ensureDefaultUser();
  const was = new Map<string, PhoneDay>();
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await db.from("Event").select("id, payload").in("id", keys.slice(i, i + 100).map(rowId));
    if (error) throw new Error(error.message);
    for (const r of data ?? []) was.set(r.id as string, r.payload as PhoneDay);
  }
  const now = new Date().toISOString();
  const rows = keys.map((day) => ({ id: rowId(day), userId: DEFAULT_USER_ID, type: REPORT, createdAt: now, payload: { ...joinDay(was.get(rowId(day)) ?? {}, days[day], grows), by: "phone", day } }));
  const { error } = await db.from("Event").upsert(rows, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return { days: keys.length, read: [...new Set(keys.flatMap((d) => Object.keys(days[d]) as Metric[]))].map((k) => SAYS[k]) };
}
export interface Heard { at: string; day: string; read: string[] }
export async function lastHeard(): Promise<Heard | null> {
  const { data, error } = await db.from("Event").select("payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", REPORT).eq("payload->>by", "phone").order("createdAt", { ascending: false }).order("id", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const r = data?.[0]; if (!r) return null;
  const p = r.payload as Record<string, unknown>;
  return { at: new Date(/Z|[+-]\d\d:?\d\d$/.test(String(r.createdAt)) ? String(r.createdAt) : `${r.createdAt}Z`).toISOString(), day: String(p.day), read: (Object.keys(SAYS) as Metric[]).filter((k) => typeof p[k] === "number").map((k) => SAYS[k]) };
}
