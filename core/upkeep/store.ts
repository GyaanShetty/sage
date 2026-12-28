import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { trashRow } from "@/core/ops/trash";
import { TZ, tzDay } from "@/lib/config";
import { addDays } from "@/core/habits";
import { assess, byNeed, gap, tidy, type Mark, type Side, type State, type Thing } from "./index";

const DEF: Record<Side, string> = { people: "people.person", house: "house.job" };
const MARK: Record<Side, string> = { people: "people.touch", house: "house.done" };
const markId = (side: Side, thing: string, day: string) => `${MARK[side]}.${thing}.${day}`;
const dayOf = (t: unknown) => { const s = String(t); return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`)); };

export async function listThings(side: Side, today = tzDay()): Promise<State[]> {
  const [defs, marks] = await Promise.all([
    db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", DEF[side]).order("createdAt", { ascending: true }).limit(400),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", MARK[side]).gte("payload->>day", addDays(today, -800)).order("payload->>day", { ascending: false }).limit(1000),
  ]);
  const broken = defs.error ?? marks.error;
  if (broken) throw new Error(broken.message);
  const all = (marks.data ?? []).map((r) => r.payload as Mark);
  return (defs.data ?? [])
    .map((r) => { const t = { ...(r.payload as Omit<Thing, "id">), id: r.id as string }; return assess({ ...t, at: t.at ?? dayOf(r.createdAt) }, all, today); })
    .sort(byNeed);
}

export async function saveThing(side: Side, raw: Record<string, unknown>): Promise<string> {
  const today = tzDay(), d = tidy(side, raw, today);
  if (typeof d === "string") throw new Error(d);
  await ensureDefaultUser();
  if (typeof raw.id === "string" && raw.id) {
    const { data: was } = await db.from("Event").select("payload").eq("id", raw.id).eq("userId", DEFAULT_USER_ID).eq("type", DEF[side]).maybeSingle();
    if (!was) throw new Error("That is no longer here.");
    const { error } = await db.from("Event").update({ payload: { ...d, at: (was.payload as Thing).at ?? today } }).eq("id", raw.id).eq("userId", DEFAULT_USER_ID);
    if (error) throw new Error(error.message);
    return raw.id;
  }
  const id = crypto.randomUUID();
  const { error } = await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: DEF[side], payload: { ...d, at: today } });
  if (error) throw new Error(error.message);
  if (typeof raw.last === "string" && raw.last) await setMark(side, id, true, raw.last);
  return id;
}

/** Set, not toggle, for the same reason a habit's tick is. */
export async function setMark(side: Side, thing: string, on: boolean, day = tzDay(), how?: string): Promise<void> {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !(gap(day, tzDay()) >= 0)) throw new Error("That day hasn't happened yet.");
  const id = markId(side, thing, day);
  if (!on) {
    const { error } = await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID);
    if (error) throw new Error(error.message);
    return;
  }
  const { data } = await db.from("Event").select("payload").eq("id", thing).eq("userId", DEFAULT_USER_ID).eq("type", DEF[side]).maybeSingle();
  if (!data) throw new Error("That is no longer here.");
  const { error } = await db.from("Event").upsert({ id, userId: DEFAULT_USER_ID, type: MARK[side], payload: { thing, day, how, name: (data.payload as Thing).name } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

/** To the trash. Its marks stay, unread, and come back with it. */
export const dropThing = (id: string): Promise<boolean> => trashRow("Event", id);
