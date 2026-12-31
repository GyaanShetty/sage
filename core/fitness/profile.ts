import type { Ate, Eats, Facts } from "./food";
import type { Setup } from "./plan";

/** What you have told it about yourself, held to what each can be. */
export interface Profile { facts: Facts; eats: Eats; setup: Setup; set: { facts: boolean; setup: boolean } }
export const FRESH: Profile = {
  facts: { sex: "", born: null, heightCm: null, weightKg: null, active: 1, goal: "keep" }, eats: "veg", setup: { days: 3, kit: "gym", aim: "size" }, set: { facts: false, setup: false },
};
type Bag = Record<string, unknown>;
const one = <T,>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
const within = (v: unknown, lo: number, hi: number): number | null => { const n = typeof v === "string" && !v.trim() ? NaN : Number(v ?? NaN); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

export function tidyProfile(raw: unknown, year = new Date().getFullYear()): Profile {
  const p = (raw ?? {}) as Bag, f = (p.facts ?? {}) as Bag, s = (p.setup ?? {}) as Bag, was = (p.set ?? {}) as Bag, born = within(f.born, year - 100, year - 13);
  const facts: Facts = {
    sex: one(f.sex, ["male", "female", ""] as const, ""), born: born === null ? null : Math.round(born), heightCm: within(f.heightCm, 120, 230), weightKg: within(f.weightKg, 30, 300),
    active: one(Number(f.active), [0, 1, 2, 3] as const, FRESH.facts.active), goal: one(f.goal, ["gain", "keep", "lose"] as const, "keep"),
  };
  return {
    facts, eats: one(p.eats, ["veg", "egg", "all"] as const, "veg"),
    setup: { days: one(Number(s.days), [2, 3, 4, 5, 6] as const, FRESH.setup.days), kit: one(s.kit, ["gym", "bells", "none"] as const, "gym"), aim: one(s.aim, ["size", "strength", "start"] as const, "size") },
    set: { facts: was.facts === true, setup: was.setup === true },
  };
}

/** A day's food. A line that isn't a sensible amount of food is left out, not guessed at. */
export function tidyFood(raw: unknown): Ate[] {
  const out: Ate[] = [];
  for (const x of (Array.isArray(raw) ? raw : []).slice(0, 80) as Bag[]) {
    const name = String(x?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60), kcal = within(x?.kcal, 0, 6000), at = Date.parse(String(x?.at));
    const g = (k: string) => Math.round((within(x?.[k], 0, 800) ?? 0) * 10) / 10;
    if (!name || kcal === null) continue;
    out.push({
      id: /^[\w-]{4,40}$/.test(String(x?.id)) ? String(x.id) : crypto.randomUUID(), name, amount: String(x?.amount ?? "").trim().slice(0, 40), at: new Date(Number.isFinite(at) ? at : Date.now()).toISOString(),
      kcal: Math.round(kcal), protein: g("protein"), carbs: g("carbs"), fat: g("fat"), fibre: g("fibre"), ...(x?.guess === true ? { guess: true } : {}),
    });
  }
  return out;
}
export interface FoodDay { day: string; items: Ate[] }
export interface Fit { today: string; year: number; profile: Profile; food: FoodDay[]; weight: { kg: number; day: string } | null; water: number | null }
