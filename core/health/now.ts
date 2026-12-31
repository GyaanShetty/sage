import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { TZ, lastDays } from "@/lib/config";
import { targetOf, total } from "@/core/fitness/food";
import { readFit } from "@/core/fitness/store";
import { burnOf, type Burn } from "./burn";
import { lastHeard, type Heard } from "./links";
import { addReport, getGoals, listDays, listWorkouts, setGoals, type Goals } from "./store";
import { paceOf, suggestWater, tidyWater, type Drink, type WaterSet } from "./water";

const REPORT = "health.report", SET = "health.water";
export interface DayBurn { day: string; steps: number | null; waterMl: number | null; active: number; total: number | null }
export interface Now {
  today: string; goals: Goals; steps: number | null; km: number | null; burn: Burn; heard: Heard | null;
  /** What the resting part still needs to be worked out. */
  needs: string[];
  water: { ml: number; goal: number; pace: number; suggest: number | null; drinks: Drink[]; fromPhone: number; set: WaterSet };
  eaten: { kcal: number; protein: number; want: number | null }; trained: { title: string; minutes: number }[]; days: DayBurn[];
}
const hourNow = () => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()), n = (t: string) => Number(p.find((x) => x.type === t)?.value); return n("hour") + n("minute") / 60; };
const iso = (v: unknown) => new Date(/Z|[+-]\d\d:?\d\d$/.test(String(v)) ? String(v) : `${v}Z`).toISOString();

async function drinksOn(day: string): Promise<Drink[]> {
  const { data, error } = await db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", REPORT).eq("payload->>day", day).not("payload->>waterMl", "is", null).order("createdAt").limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((r) => (r.payload as { by?: string }).by !== "phone").map((r) => ({ id: r.id as string, ml: Number((r.payload as { waterMl: number }).waterMl) || 0, at: iso(r.createdAt) })).filter((d) => d.ml);
}
export async function readWaterSet(): Promise<WaterSet> {
  const { data } = await db.from("Event").select("payload").eq("id", SET).eq("userId", DEFAULT_USER_ID).limit(1);
  return tidyWater(data?.[0]?.payload);
}
export async function saveWaterSet(some: Partial<WaterSet>, goal?: number): Promise<void> {
  const payload = tidyWater({ ...(await readWaterSet()), ...some });
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id: SET, userId: DEFAULT_USER_ID, type: SET, payload: { ...payload } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
  if (goal !== undefined) await setGoals({ waterMl: goal });
}
export async function drink(ml: number): Promise<string> { await ensureDefaultUser(); return addReport({ waterMl: ml }); }
/** How much one drink can be. */
export const aDrink = (v: unknown): number | null => { const n = Math.round(Number(v)); return n >= 30 && n <= 3000 ? n : null; };

/** Everything about today's body, worked out once, for the page, the widgets and the chat. */
export async function readNow(back = 14): Promise<Now> {
  const [fit, days, workouts, goals, set, heard] = await Promise.all([readFit(), listDays(back + 1), listWorkouts(back + 1), getGoals(), readWaterSet(), lastHeard()]);
  const day = fit.today, drinks = await drinksOn(day), hour = hourNow(), kg = fit.weight?.kg ?? fit.profile.facts.weightKg, facts = fit.profile.facts;
  const of = (d: string) => {
    const m = days.find((x) => x.day === d), moved = workouts.filter((w) => w.day === d).map((w) => ({ kind: w.type, minutes: w.minutes, how: w.intensity, kcal: w.kcal }));
    return { m, burn: burnOf({ facts, kg, year: fit.year, steps: m?.steps ?? null, distanceKm: m?.distanceKm ?? null, phone: m?.activeKcal ?? null, phoneAll: m?.totalKcal ?? null, moved, gone: d === day ? hour / 24 : 1 }) };
  };
  const now = of(day), ml = Math.round(now.m?.waterMl ?? 0), mine = drinks.reduce((a, d) => a + d.ml, 0), trained = workouts.filter((w) => w.day === day);
  const ate = total(fit.food.find((d) => d.day === day)?.items ?? []), t = targetOf({ ...facts, weightKg: kg }, fit.year);
  return {
    today: day, goals, steps: now.m?.steps ?? null, km: now.m?.distanceKm ?? null, burn: now.burn, heard,
    needs: [...(kg ? [] : ["weight"]), ...(facts.heightCm ? [] : ["height"]), ...(facts.born ? [] : ["year of birth"])],
    water: { ml, goal: goals.waterMl, pace: paceOf(goals.waterMl, set, hour), suggest: suggestWater(kg, trained.reduce((a, w) => a + w.minutes, 0)), drinks, fromPhone: Math.max(0, ml - mine), set },
    eaten: { kcal: Math.round(now.m?.dietaryKcal ?? ate.kcal), protein: Math.round(now.m?.proteinG ?? ate.protein), want: t?.kcal ?? null }, trained: trained.map((w) => ({ title: w.type, minutes: w.minutes })),
    // A day with nothing in it is a day nothing was recorded, not a day spent in bed.
    days: lastDays(back).sort().map((d) => { const x = of(d), any = x.m?.steps || x.burn.active; return { day: d, steps: x.m?.steps ?? null, waterMl: x.m?.waterMl ?? null, active: x.burn.active, total: any ? x.burn.total : null }; }),
  };
}

/** The water reminder. Says nothing unless it was asked to. */
export async function waterReminder(): Promise<{ sent: number } | { skipped: string }> {
  const set = await readWaterSet(); if (!set.remind) return { skipped: "not switched on" };
  const { nudgeWater } = await import("./water"), n = await readNow(1), last = n.water.drinks.at(-1);
  const line = nudgeWater({ ml: n.water.ml, goal: n.water.goal, set, hour: hourNow(), sinceMin: last ? (Date.now() - Date.parse(last.at)) / 60_000 : null });
  if (!line) return { skipped: "on track" };
  const { sendPush } = await import("@/infrastructure/push");
  return { sent: await sendPush({ title: "Water", body: line, tag: "water", url: "/fitness" }) };
}
