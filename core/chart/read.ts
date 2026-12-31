import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { TZ, tzDay } from "@/lib/config";
import { buildChart, type ByDay, type Chart, type SeriesId, type Spec } from "./index";

/** The rows behind each line, added up by day. */
type Bag = Record<string, unknown>;
interface Row { type: string; payload: Bag; createdAt: string }

const utc = (t: unknown): string => { const s = String(t ?? ""); return /(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`; };
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const dayOf = (r: Row): string | null => {
  const p = r.payload;
  for (const v of [p.day, p.date, p.at, r.createdAt]) {
    if (typeof v !== "string") continue;
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return v;
    const t = Date.parse(utc(v));
    if (Number.isFinite(t)) return dayFmt.format(t);
  }
  return null;
};

async function rows(types: string[], days: number): Promise<Row[]> {
  // A day typed in later is written later, never earlier, so nothing is missed at the near end.
  const since = new Date(Date.now() - (days + 2) * 86_400_000).toISOString(), out: Row[] = [];
  for (let page = 0; page < 6; page++) {
    const { data, error } = await db.from("Event").select("type, payload, createdAt").eq("userId", DEFAULT_USER_ID).in("type", types)
      .gte("createdAt", since).order("createdAt", { ascending: false }).order("id").range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Row[]).map((r) => ({ ...r, payload: r.payload ?? {} })));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

const gather = (list: Row[], value: (r: Row) => number): ByDay => {
  const out: ByDay = new Map();
  for (const r of list) { const d = dayOf(r), v = value(r); if (d && v) out.set(d, (out.get(d) ?? 0) + v); }
  return out;
};

const BODY = { steps: "steps", sleep: "sleepHours", water: "waterMl", weight: "weightKg", calories: "dietaryKcal", protein: "proteinG", heart: "restingHr" } as const;

async function load(id: SeriesId, days: number): Promise<ByDay> {
  if (id in BODY) {
    const field = BODY[id as keyof typeof BODY], by = id === "water" ? 1000 : 1;
    const { listDays } = await import("@/core/health/store");
    return new Map((await listDays(days)).flatMap((d) => (typeof d[field] === "number" ? [[d.day, (d[field] as number) / by] as const] : [])));
  }
  switch (id) {
    case "exercise": { const { listWorkouts } = await import("@/core/health/store"), out: ByDay = new Map(); for (const w of await listWorkouts(days)) if (w.minutes) out.set(w.day, (out.get(w.day) ?? 0) + w.minutes); return out; }
    case "lifted": return gather(await rows(["health.workout"], days), (r) => num(r.payload.volumeKg));
    case "spend": return gather(await rows(["finance.expense"], days), (r) => num(r.payload.amount));
    case "income": return gather(await rows(["money.in"], days), (r) => num(r.payload.amount));
    case "balance": { const { balanceDays } = await import("@/core/money/store"); return new Map((await balanceDays(days)).map((p) => [p.day, p.v])); }
    case "study": return gather(await rows(["study.session", "focus.session", "skill.log"], days), (r) => Math.min(960, num(r.payload.minutes)));
    case "habits": return gather(await rows(["habit.tick"], days), () => 1);
    case "tasks": return gather(await rows(["task.done"], days), () => 1);
    case "commits": return gather(await rows(["code.push"], days), () => 1);
    case "portfolio": { const { listSnapshots } = await import("@/core/portfolio/snapshots"); return new Map((await listSnapshots(days)).map((s) => [s.day, s.value])); }
    default: return new Map();
  }
}

export async function readChart(spec: Spec): Promise<Chart> {
  const ids = [spec.series, ...(spec.against ? [spec.against] : [])];
  // Twice as far back, for "up on the month before".
  const data = await Promise.all(ids.map((id) => load(id, spec.days * 2)));
  return buildChart(spec, tzDay(), Object.fromEntries(ids.map((id, i) => [id, data[i]])));
}
