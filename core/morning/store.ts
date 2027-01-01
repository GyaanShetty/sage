import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { tzDay } from "@/lib/config";
import { addToToday } from "@/core/brain/store";
import { asNote, newRun, streakOf, tidyRun, tidySetup, type Put, type Run } from "./index";

const RUN = "morning.run", SETUP = "morning.setup";
const runId = (day: string) => `morning-${DEFAULT_USER_ID}-${day}`, setupId = `morning-setup-${DEFAULT_USER_ID}`;
const keep = async (id: string, type: string, payload: object) => { const { error } = await db.from("Event").upsert({ id, userId: DEFAULT_USER_ID, type, payload }, { onConflict: "id" }); if (error) throw new Error(error.message); };

export interface Morning { setup: Put[]; run: Run; streak: number; past: { day: string; minutes: number; ended: boolean }[] }
export async function readMorning(today = tzDay()): Promise<Morning> {
  const [s, r] = await Promise.all([
    db.from("Event").select("payload").eq("id", setupId).eq("userId", DEFAULT_USER_ID).maybeSingle(),
    db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", RUN).order("createdAt", { ascending: false }).limit(120),
  ]);
  const bad = s.error ?? r.error;
  if (bad) throw new Error(bad.message);
  const runs = r.data!.map((x) => x.payload as Run);
  return {
    setup: tidySetup((s.data?.payload as { steps?: unknown } | undefined)?.steps), run: runs.find((x) => x.day === today) ?? newRun(today), streak: streakOf(runs.filter((x) => x.ended).map((x) => x.day), today),
    past: runs.map((x) => ({ day: x.day, minutes: Math.round(Object.values(x.spent ?? {}).reduce((a, b) => a + (b ?? 0), 0) / 60), ended: !!x.ended })),
  };
}
export const saveSetup = async (raw: unknown): Promise<Put[]> => { const steps = tidySetup(raw); await keep(setupId, SETUP, { steps }); return steps; };

export async function saveRun(raw: unknown, today = tzDay()): Promise<Run> {
  const { data, error } = await db.from("Event").select("payload").eq("id", runId(today)).eq("userId", DEFAULT_USER_ID).maybeSingle();
  if (error) throw new Error(error.message);
  const had = (data?.payload as Run | undefined) ?? newRun(today), run = tidyRun(had, raw);
  await keep(runId(today), RUN, run);
  // Written into the day once, when it is first finished.
  if (run.ended && !had.ended && (run.top.length || run.words.some((w) => w.trim()))) await addToToday(asNote(run), true);
  return run;
}
