import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

const TYPE = "code.scratch";
export interface Scrap { id: string; name: string; lang: string; code: string; stdin: string; at: string }

export async function listScraps(): Promise<Scrap[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE).order("createdAt", { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  return data.map((r) => ({ ...(r.payload as Omit<Scrap, "id">), id: r.id as string })).sort((a, b) => b.at.localeCompare(a.at));
}
export async function saveScrap(s: { id: string; name: string; lang: string; code: string; stdin: string }): Promise<Scrap> {
  const payload = { name: s.name.trim().slice(0, 80) || "Scratch", lang: s.lang, code: s.code.slice(0, 60_000), stdin: s.stdin.slice(0, 20_000), at: new Date().toISOString() };
  const { error } = await db.from("Event").upsert({ id: s.id, userId: DEFAULT_USER_ID, type: TYPE, payload }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return { id: s.id, ...payload };
}
export async function dropScrap(id: string): Promise<void> {
  const { error } = await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", TYPE);
  if (error) throw new Error(error.message);
}
