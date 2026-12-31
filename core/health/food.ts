import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { tidyFood, type FoodDay } from "@/core/fitness/profile";

/** What was eaten, a row to a day. Read here so the daily figures can count it without a circle of imports. */
export const FOOD = "health.food";
export async function readFoodDays(days: number): Promise<FoodDay[]> {
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", FOOD).gte("payload->>day", from).limit(400);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.payload as { day?: unknown; items?: unknown }).filter((p) => /^\d{4}-\d\d-\d\d$/.test(String(p?.day)))
    .map((p) => ({ day: String(p.day), items: tidyFood(p.items) })).sort((a, b) => a.day.localeCompare(b.day));
}
