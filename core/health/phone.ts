/**
 * What a phone sends, whichever app sent it.
 *
 * Four shapes come in: the plain names a Shortcut posts, Health Auto Export on
 * an iPhone, and Life Dashboard and Health Connect Export on Android. All come
 * out as days with the same few numbers. No database here.
 */
export type Metric = "steps" | "activeKcal" | "totalKcal" | "distanceKm" | "restingHr" | "sleepHours" | "weightKg" | "waterMl" | "spo2" | "dietaryKcal" | "proteinG";
export type PhoneDay = Partial<Record<Metric, number>>;
export interface FromPhone { days: Record<string, PhoneDay>; /** Running totals from an app that may resend an old one, so the larger stands. */ grows: boolean }
type Bag = Record<string, unknown>;

const LIMIT: Record<Metric, [number, number]> = { steps: [1, 200_000], activeKcal: [1, 15_000], totalKcal: [1, 20_000], distanceKm: [0.01, 400], restingHr: [25, 220], sleepHours: [0.2, 24], weightKg: [20, 400], waterMl: [1, 20_000], spo2: [50, 100], dietaryKcal: [1, 20_000], proteinG: [1, 1000] };
const WHOLE = new Set<Metric>(["steps", "activeKcal", "totalKcal", "restingHr", "waterMl", "dietaryKcal", "proteinG"]);
export const SAYS: Record<Metric, string> = { steps: "steps", activeKcal: "active energy", totalKcal: "calories burned", distanceKm: "distance", restingHr: "resting heart", sleepHours: "sleep", weightKg: "weight", waterMl: "water", spo2: "blood oxygen", dietaryKcal: "food energy", proteinG: "protein" };

/** "8,420", "8420 count", "71,4", or a sample to a line, which is what a Shortcut gives when the samples aren't grouped. */
export function amount(v: unknown, sum = false): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (Array.isArray(v)) return amount(v.join("\n"), sum);
  if (typeof v !== "string") return null;
  const all = v.split(/\n+/).map((line) => { const m = line.replace(/[\s\u00a0\u202f]/g, "").match(/^-?\d[\d.,]*/)?.[0]; return m ? Number(/^\d+,\d{1,2}$/.test(m) ? m.replace(",", ".") : m.replace(/,/g, "")) : NaN; }).filter(Number.isFinite);
  return all.length ? (sum ? all.reduce((a, b) => a + b, 0) : all[all.length - 1]) : null;
}

const NAMES: [Metric, string[], boolean][] = [
  ["steps", ["steps", "stepCount", "step_count"], true], ["activeKcal", ["activeKcal", "activeEnergy", "calories", "kcal"], true], ["totalKcal", ["totalKcal", "totalCalories"], true], ["distanceKm", ["distanceKm", "distance"], true],
  ["restingHr", ["restingHr", "hr", "heartRate"], false], ["sleepHours", ["sleepHours", "sleep"], false], ["weightKg", ["weightKg", "weight"], false], ["waterMl", ["waterMl", "water"], true],
  ["spo2", ["spo2", "oxygenSaturation", "bloodOxygen"], false], ["dietaryKcal", ["dietaryKcal", "dietaryEnergy", "caloriesConsumed"], true], ["proteinG", ["proteinG", "protein"], true],
];
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const rows = (v: unknown): Bag[] => (Array.isArray(v) ? v : []).filter((x): x is Bag => !!x && typeof x === "object").slice(0, 5000);

export function readPhone(raw: unknown, today: string, dayOf: (iso: string) => string): FromPhone {
  const b = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Bag, days: Record<string, PhoneDay> = {};
  const first = new Date(Date.parse(`${today}T00:00:00Z`) - 400 * 86_400_000).toISOString().slice(0, 10);
  const put = (day: unknown, k: Metric, v: number | null, how: "set" | "max" | "add" = "set") => {
    if (!isDay(day) || day > today || day < first || v === null || !Number.isFinite(v)) return;
    const row = (days[day] ??= {}), was = row[k];
    row[k] = how === "add" ? (was ?? 0) + v : how === "max" ? Math.max(was ?? 0, v) : v;
  };
  const when = (v: unknown) => { const t = Date.parse(String(v)); return Number.isFinite(t) ? dayOf(new Date(t).toISOString()) : null; };
  let grows = true;
  const metrics = (b.data as Bag | undefined)?.metrics;

  if (Array.isArray(b.messages)) {
    // Health Connect Export: a day to a message, named the way its payload guide names them.
    const n = (o: unknown, ...ks: string[]) => { for (const k of ks) { const v = amount((o as Bag | undefined)?.[k]); if (v !== null) return v; } return null; };
    for (const m of rows(b.messages)) {
      put(m.date, "steps", n(m.steps, "total_steps"));
      const min = n(m.sleep, "total_duration_minutes"); put(m.date, "sleepHours", min === null ? null : min / 60);
    }
  } else if (Array.isArray(metrics)) {
    // Health Auto Export: a list to a metric, one entry or many to a day.
    const OF: Record<string, [Metric, "set" | "add"]> = { step_count: ["steps", "add"], active_energy: ["activeKcal", "add"], walking_running_distance: ["distanceKm", "add"], resting_heart_rate: ["restingHr", "set"], weight_body_mass: ["weightKg", "set"], dietary_water: ["waterMl", "add"], blood_oxygen_saturation: ["spo2", "set"], dietary_energy: ["dietaryKcal", "add"], protein: ["proteinG", "add"], sleep_analysis: ["sleepHours", "set"] };
    for (const m of rows(metrics)) {
      const to = OF[String(m.name)], unit = String(m.units ?? "").toLowerCase(); if (!to) continue;
      const by = unit === "kj" ? 1 / 4.184 : unit === "mi" ? 1.60934 : unit === "lb" ? 0.45359 : unit === "l" ? 1000 : unit.startsWith("fl_oz") ? 29.57 : 1;
      for (const x of rows(m.data)) { const v = amount(to[0] === "sleepHours" ? x.totalSleep ?? x.asleep : x.qty); put(String(x.date ?? "").slice(0, 10), to[0], v === null ? null : v * by, to[1]); }
    }
  } else if (b.source === "health_connect" || b.source === "healthkit" || Array.isArray(b.daily_totals)) {
    // Life Dashboard: its own day totals, which count a walk once however many apps saw it.
    for (const t of rows(b.daily_totals)) {
      put(t.date, "steps", amount(t.steps)); put(t.date, "activeKcal", amount(t.active_calories)); put(t.date, "totalKcal", amount(t.total_calories));
      const m = amount(t.distance_meters); put(t.date, "distanceKm", m === null ? null : m / 1000);
    }
    for (const s of rows(b.sleep)) { const v = amount(s.duration_seconds); put(when(s.session_end_time), "sleepHours", v === null ? null : v / 3600, "max"); }
    for (const w of rows(b.weight)) put(when(w.time), "weightKg", amount(w.kilograms));
    for (const h of rows(b.resting_heart_rate)) put(when(h.time), "restingHr", amount(h.bpm));
    for (const o of rows(b.oxygen_saturation)) put(when(o.time), "spo2", amount(o.percentage));
  } else {
    grows = false;
    const day = isDay(b.day) ? b.day : today;
    for (const [k, names, sum] of NAMES) for (const name of names) if (b[name] !== undefined) { put(day, k, amount(b[name], sum)); break; }
    const min = amount(b.sleepMinutes); if (min !== null) put(day, "sleepHours", min / 60);
  }

  for (const [day, row] of Object.entries(days)) {
    for (const k of Object.keys(row) as Metric[]) { const v = row[k]!, [lo, hi] = LIMIT[k]; if (v < lo || v > hi) delete row[k]; else row[k] = WHOLE.has(k) ? Math.round(v) : Math.round(v * 100) / 100; }
    if (!Object.keys(row).length) delete days[day];
  }
  return { days, grows };
}

const GROWS = new Set<Metric>(["steps", "activeKcal", "totalKcal", "distanceKm", "sleepHours"]);
/** New figures over old ones for the same day. */
export function joinDay(was: PhoneDay, now: PhoneDay, grows: boolean): PhoneDay {
  const out = { ...was };
  for (const [k, v] of Object.entries(now) as [Metric, number][]) out[k] = grows && GROWS.has(k) ? Math.max(was[k] ?? 0, v) : v;
  return out;
}
