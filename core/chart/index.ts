import { addDays, weekday } from "@/core/habits";

/**
 * A chart of something he records, asked for in words.
 *
 * The model picks from this list and nothing else: which record, how far back,
 * grouped how. Every figure is worked out here from the rows, so a chart can be
 * the wrong question but never a made-up answer.
 */
export const SERIES = {
  steps: { name: "Steps", how: "avg", unit: "steps", gap: true, href: "/health" },
  sleep: { name: "Sleep", how: "avg", unit: "h", gap: true, href: "/health" },
  water: { name: "Water", how: "avg", unit: "L", gap: true, href: "/health" },
  weight: { name: "Weight", how: "avg", unit: "kg", gap: true, href: "/health" },
  calories: { name: "Calories eaten", how: "avg", unit: "kcal", gap: true, href: "/health" },
  protein: { name: "Protein", how: "avg", unit: "g", gap: true, href: "/health" },
  heart: { name: "Resting heart rate", how: "avg", unit: "bpm", gap: true, href: "/health" },
  exercise: { name: "Exercise", how: "sum", unit: "min", gap: false, href: "/health" },
  lifted: { name: "Weight lifted", how: "sum", unit: "kg", gap: false, href: "/health" },
  spend: { name: "Spending", how: "sum", unit: "₹", gap: false, href: "/budget" },
  income: { name: "Money in", how: "sum", unit: "₹", gap: false, href: "/budget" },
  balance: { name: "Balance", how: "last", unit: "₹", gap: true, href: "/budget" },
  study: { name: "Study", how: "sum", unit: "min", gap: false, href: "/study" },
  habits: { name: "Habits ticked", how: "sum", unit: "", gap: false, href: "/habits" },
  tasks: { name: "Tasks finished", how: "sum", unit: "", gap: false, href: "/workspace" },
  commits: { name: "Code pushed", how: "sum", unit: "", gap: false, href: "/code" },
  portfolio: { name: "Portfolio value", how: "last", unit: "₹", gap: true, href: "/portfolio" },
} as const satisfies Record<string, { name: string; how: "avg" | "sum" | "last"; unit: string; /** A day with nothing written is unknown, and not a zero. */ gap: boolean; href: string }>;

export type SeriesId = keyof typeof SERIES;
export const SERIES_IDS = Object.keys(SERIES) as [SeriesId, ...SeriesId[]];
export const isSeries = (v: unknown): v is SeriesId => typeof v === "string" && Object.hasOwn(SERIES, v);

export const GROUPS = ["day", "week", "month", "weekday"] as const;
export type Group = (typeof GROUPS)[number];
export interface Spec { series: SeriesId; days: number; by: Group; against?: SeriesId }

/** More bars than this and they stop being bars. */
const MOST = 92;

export function tidySpec(raw: { series?: unknown; days?: unknown; by?: unknown; against?: unknown }): Spec | null {
  if (!isSeries(raw.series)) return null;
  const n = Math.round(Number(raw.days)), days = Number.isFinite(n) && n > 0 ? Math.max(7, Math.min(365, n)) : 30;
  let by: Group = GROUPS.includes(raw.by as Group) ? (raw.by as Group) : "day";
  if (by === "day" && days > MOST) by = "week";
  if (by === "month" && days < 60) by = "week";
  const against = isSeries(raw.against) && raw.against !== raw.series ? raw.against : undefined;
  return { series: raw.series, days, by, ...(against ? { against } : {}) };
}

/** The whole spec in one word, so a pinned chart is only its name. */
export const specId = (s: Spec): string => ["chart:" + s.series, s.days, s.by, ...(s.against ? [s.against] : [])].join(".");
export function readSpecId(id: unknown): Spec | null {
  if (typeof id !== "string" || !id.startsWith("chart:")) return null;
  const [series, days, by, against] = id.slice(6).split(".");
  const s = tidySpec({ series, days, by, against });
  return s && specId(s) === id ? s : null;
}

const EVERY: Record<Group, string> = { day: "", week: ", week by week", month: ", month by month", weekday: ", by day of the week" };
export const spanSaid = (days: number): string => (days === 7 ? "7 days" : days % 365 === 0 ? "a year" : days % 30 === 0 && days >= 60 ? `${days / 30} months` : `${days} days`);
export const titleOf = (s: Spec): string => (s.against ? `${SERIES[s.series].name} and ${SERIES[s.against].name.toLowerCase()}` : SERIES[s.series].name) + EVERY[s.by];

export function sayValue(id: SeriesId, n: number): string {
  const { unit } = SERIES[id], a = Math.abs(n);
  if (unit === "₹") return `${n < 0 ? "-" : ""}₹${a >= 1e7 ? `${(a / 1e7).toFixed(1)}cr` : a >= 1e5 ? `${(a / 1e5).toFixed(1)}L` : Math.round(a).toLocaleString("en-IN")}`;
  if (unit === "min") return a >= 60 ? `${Math.floor(a / 60)}h ${String(Math.round(a % 60)).padStart(2, "0")}m` : `${Math.round(a)}m`;
  if (unit === "h") return `${Math.floor(a)}h ${String(Math.round((a % 1) * 60) % 60).padStart(2, "0")}m`;
  const text = a >= 100 || Number.isInteger(Math.round(a * 10) / 10) ? Math.round(n).toLocaleString("en-IN") : (Math.round(n * 10) / 10).toString();
  return unit && unit !== "steps" ? `${text} ${unit}` : text;
}

export type ByDay = Map<string, number>;
export interface ChartDot { at: string; tick: string; v: number | null }
export interface Half { id: SeriesId; name: string; dots: ChartDot[]; bars: boolean; /** The one line under the title. */ total: number | null; average: number | null; best: { at: string; v: number } | null; least: { at: string; v: number } | null; /** Per cent, against the same stretch before it. */ change: number | null; filled: number }
export interface Link { r: number; n: number; say: string; /** The second one, on the days the first was high and on the days it was low. */ split: { high: number; low: number; at: number } | null }
export interface Chart { spec: Spec; id: string; title: string; halves: Half[]; link: Link | null; from: string; to: string }

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }); return (day: string) => f.format(new Date(`${day}T12:00:00Z`)); };
const short = fmt({ day: "numeric", month: "short" }), long = fmt({ weekday: "short", day: "numeric", month: "short" }), month = fmt({ month: "short" }), monthLong = fmt({ month: "long", year: "numeric" });
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const roll = (id: SeriesId, vs: (number | null)[]): number | null => {
  const real = vs.filter((v): v is number => v !== null);
  if (!real.length) return null;
  const how = SERIES[id].how;
  return how === "last" ? real[real.length - 1] : how === "sum" ? real.reduce((a, b) => a + b, 0) : real.reduce((a, b) => a + b, 0) / real.length;
};
const mean = (vs: number[]) => (vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null);

function half(id: SeriesId, spec: Spec, today: string, data: ByDay): Half {
  const gap = SERIES[id].gap, at = (d: string): number | null => data.get(d) ?? (gap ? null : 0);
  const days = Array.from({ length: spec.days }, (_, i) => addDays(today, i - spec.days + 1)), before = days.map((d) => addDays(d, -spec.days));
  let dots: ChartDot[];
  if (spec.by === "day") dots = days.map((d) => ({ at: long(d), tick: short(d), v: at(d) }));
  else if (spec.by === "weekday") dots = WEEK.map((w, i) => { const on = days.filter((d) => weekday(d) === i).map(at).filter((v): v is number => v !== null); return { at: w, tick: w, v: mean(on) }; });
  else {
    const groups = new Map<string, string[]>();
    for (const d of days) { const k = spec.by === "month" ? d.slice(0, 7) : addDays(d, -weekday(d)); groups.set(k, [...(groups.get(k) ?? []), d]); }
    dots = [...groups].map(([k, ds]) => ({ at: spec.by === "month" ? monthLong(`${k}-15`) : `Week of ${short(k)}`, tick: spec.by === "month" ? month(`${k}-15`) : short(k), v: roll(id, ds.map(at)) }));
  }
  const now = days.map(at), real = now.filter((v): v is number => v !== null), filled = days.filter((d) => data.has(d)).length;
  const was = roll(id, before.map(at)), is = roll(id, now), hadBefore = before.filter((d) => data.has(d)).length >= Math.min(3, filled);
  const drawn = dots.filter((d): d is ChartDot & { v: number } => d.v !== null), sorted = [...drawn].sort((a, b) => b.v - a.v);
  const top = sorted[0], low = sorted[sorted.length - 1];
  return {
    id, name: SERIES[id].name, dots, bars: SERIES[id].how === "sum" || spec.by === "weekday",
    total: SERIES[id].how === "sum" ? is : null, average: mean(real), filled,
    best: top && filled ? { at: top.at, v: top.v } : null, least: low && filled && low !== top ? { at: low.at, v: low.v } : null,
    change: filled && hadBefore && was && is !== null ? ((is - was) / Math.abs(was)) * 100 : null,
  };
}

/** How far two things move together, on the days both are written down. */
export function linkOf(a: ByDay, b: ByDay, days: string[], ids: [SeriesId, SeriesId]): Link | null {
  const zero = (id: SeriesId, m: ByDay, d: string) => m.get(d) ?? (SERIES[id].gap ? null : 0);
  // Days with neither written are days nothing was recorded, and prove nothing.
  const pairs = days.filter((d) => a.has(d) || b.has(d)).map((d) => [zero(ids[0], a, d), zero(ids[1], b, d)]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null);
  if (pairs.length < 8) return null;
  const n = pairs.length, mx = pairs.reduce((s, p) => s + p[0], 0) / n, my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; }
  if (!xx || !yy) return null;
  const r = xy / Math.sqrt(xx * yy), at = [...pairs].sort((p, q) => p[0] - q[0])[Math.floor(n / 2)][0];
  const high = pairs.filter((p) => p[0] >= at).map((p) => p[1]), low = pairs.filter((p) => p[0] < at).map((p) => p[1]);
  const strength = Math.abs(r), sure = strength > 2 / Math.sqrt(n);
  const [x, y] = [SERIES[ids[0]].name, SERIES[ids[1]].name.toLowerCase()];
  const say = !sure || strength < 0.2 ? `${x} and ${y} don't move together over these ${n} days.`
    : `${x} and ${y} ${r > 0 ? "rise and fall together" : "go opposite ways"}${strength < 0.5 ? ", loosely" : ""}, over ${n} days. That doesn't show one causes the other.`;
  return { r: Math.round(r * 100) / 100, n, say, split: sure && low.length >= 3 && high.length >= 3 ? { high: mean(high)!, low: mean(low)!, at } : null };
}

export function buildChart(spec: Spec, today: string, data: Partial<Record<SeriesId, ByDay>>): Chart {
  const ids = [spec.series, ...(spec.against ? [spec.against] : [])], days = Array.from({ length: spec.days }, (_, i) => addDays(today, i - spec.days + 1));
  const link = spec.against ? linkOf(data[spec.series] ?? new Map(), data[spec.against] ?? new Map(), days, [spec.series, spec.against]) : null;
  return { spec, id: specId(spec), title: titleOf(spec), halves: ids.map((id) => half(id, spec, today, data[id] ?? new Map())), link, from: days[0], to: today };
}

/** What a chart says in one breath. The same words go to the model and under the picture. */
export function sayHalf(h: Half, spec: Spec): string {
  if (!h.filled) return `Nothing recorded in ${spanSaid(spec.days)}.`;
  const v = (n: number) => sayValue(h.id, n), how = SERIES[h.id].how;
  return [
    how === "last" ? `${v(h.dots.filter((d) => d.v !== null).at(-1)!.v!)} now` : h.total !== null ? `${v(h.total)} in ${spanSaid(spec.days)}` : `${v(h.average!)} on average`,
    h.change !== null && Math.abs(h.change) >= 1 ? `${h.change > 0 ? "up" : "down"} ${Math.round(Math.abs(h.change))}% on the ${spanSaid(spec.days)} before` : "",
    h.best && spec.by !== "day" ? `most ${spec.by === "weekday" ? `on ${h.best.at}` : `in ${h.best.at.replace(/^Week/, "the week")}`}` : h.best ? `highest ${v(h.best.v)} on ${h.best.at}` : "",
  ].filter(Boolean).join(", ") + ".";
}
