import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { tidyKept, tidyStation, type Kept, type Station } from "./index";

const KEPT = "sound.kept";
export async function readKept(): Promise<Kept> {
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", KEPT).limit(1);
  if (error) throw new Error(error.message);
  return tidyKept(data?.[0]?.payload);
}
export async function saveKept(raw: unknown): Promise<Kept> {
  await ensureDefaultUser();
  const clean = tidyKept(raw);
  const { error } = await db.from("Event").upsert({ id: KEPT, userId: DEFAULT_USER_ID, type: KEPT, payload: { ...clean, at: new Date().toISOString() } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  return clean;
}

const HOSTS = ["de1", "nl1", "at1"];
/** Radio-Browser: a public list of stations kept by volunteers. Only those a page can play. */
export async function findStations(q: string, tag: string): Promise<Station[]> {
  const ask = new URLSearchParams({ hidebroken: "true", is_https: "true", order: "clickcount", reverse: "true", limit: "60", ...(q ? { name: q } : {}), ...(tag ? { tag } : {}) });
  for (const h of HOSTS) {
    const r = await fetch(`https://${h}.api.radio-browser.info/json/stations/search?${ask}`, { headers: { "user-agent": "personal-dashboard/1.0", accept: "application/json" }, signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (!Array.isArray(j)) continue;
    const seen = new Set<string>();
    return (j as { stationuuid?: string; name?: string; url_resolved?: string; country?: string; tags?: string; codec?: string; hls?: number; lastcheckok?: number }[])
      .filter((s) => !s.hls && s.lastcheckok !== 0 && /^(MP3|AAC\+?)$/i.test(s.codec ?? ""))
      .map((s) => tidyStation({ id: s.stationuuid, name: s.name, url: s.url_resolved, from: s.country, tags: (s.tags ?? "").split(",") }))
      .filter((s): s is Station => { if (!s || seen.has(s.name.toLowerCase())) return false; seen.add(s.name.toLowerCase()); return true; }).slice(0, 30);
  }
  throw new Error("The station list didn't answer. Try again in a minute.");
}
