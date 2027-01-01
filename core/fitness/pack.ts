import { times, type Read, type Sums } from "./food";

/**
 * A packet, from the number under its barcode.
 *
 * The figures come from Open Food Facts, which people fill in by hand, so some
 * are missing and a few are wrong. What you put right yourself is kept and
 * wins from then on.
 */
export interface Pack { code: string; name: string; brand: string; /** For 100 g or 100 ml. Null when nobody has filled it in. */ per: Sums | null; unit: "g" | "ml"; serving: number | null; whole: number | null; from: "off" | "you"; /** Figures that are for it cooked as the packet says. */ made?: true; /** Left blank by whoever filled it in. */ blank?: (keyof Sums)[]; /** How much you last had. */ last?: number }
type Bag = Record<string, unknown>;

/** EAN-13, EAN-8, UPC-A and the 14-digit one. A misread digit fails the sum at the end. */
export function codeOf(raw: string): string | null {
  const d = raw.replace(/[\s-]/g, ""); if (!/^(?:\d{8}|\d{12,14})$/.test(d)) return null;
  const sum = [...d].reverse().reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  if (sum % 10 || !Number(d)) return null;
  return d.length === 12 ? `0${d}` : d.length === 14 && d[0] === "0" ? d.slice(1) : d;
}

/** Printed by the shop for its own loose or weighed things, so the same number is a different food next door. */
export const ownLabel = (code: string): boolean => code.length === 13 && /^0?2/.test(code);

const num = (v: unknown, lo: number, hi: number): number | null => { const n = typeof v === "string" ? (v.trim() ? Number(v.replace(",", ".")) : NaN) : typeof v === "number" ? v : NaN; return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const r1 = (n: number) => Math.round(n * 10) / 10, text = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** What the protein, carbohydrate and fat come to. */
export const addsTo = (p: Sums): number => p.protein * 4 + p.carbs * 4 + p.fat * 9;
/** Far enough apart that one of them was typed in wrong. */
export const odd = (p: Sums): boolean => p.protein + p.carbs + p.fat > 105 || (Math.max(p.kcal, addsTo(p)) > 40 && Math.abs(addsTo(p) - p.kcal) > Math.max(p.kcal, addsTo(p)) * 0.3);

/** "400 g e", "6 x 50g", "1.5 L". */
export function sizeOf(said: string): { n: number; unit: "g" | "ml" } | null {
  const m = said.toLowerCase().replace(/(\d),(\d)/g, "$1.$2").match(/(?:(\d+)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|gms?|grams?|g|ml|cl|l|litres?|liters?)?\b/);
  if (!m) return null;
  const u = m[3] ?? "g", n = Number(m[2]) * (m[1] ? Number(m[1]) : 1) * (u === "kg" || /^l/.test(u) ? 1000 : u === "cl" ? 10 : 1);
  return n > 0 && n <= 20_000 ? { n: r1(n), unit: /^(?:ml|cl|l)/.test(u) ? "ml" : "g" } : null;
}

/** One product as Open Food Facts gives it. */
export function packOf(raw: unknown, code: string): Pack | null {
  const p = raw as Bag | null; if (!p || typeof p !== "object") return null;
  const n = (p.nutriments ?? {}) as Bag, brand = text(p.brands, 80).split(",")[0].trim(), name = text(p.product_name_en, 60) || text(p.product_name, 60);
  const read = (end: string) => {
    const kj = num(n[`energy${end}`], 0, 4000), g = (k: string) => num(n[`${k}${end}`], 0, 100), got = { kcal: num(n[`energy-kcal${end}`], 0, 950) ?? (kj === null ? null : kj / 4.184), protein: g("proteins"), carbs: g("carbohydrates"), fat: g("fat"), fibre: g("fiber") };
    if (got.kcal === null && (got.protein === null || got.carbs === null || got.fat === null)) return null;
    const per = { protein: r1(got.protein ?? 0), carbs: r1(got.carbs ?? 0), fat: r1(got.fat ?? 0), fibre: r1(got.fibre ?? 0) };
    return { per: { kcal: Math.round(got.kcal ?? addsTo({ kcal: 0, ...per })), ...per }, blank: (Object.keys(got) as (keyof Sums)[]).filter((k) => k !== "kcal" && got[k] === null) };
  };
  const sold = read("_100g"), made = sold ? null : read("_prepared_100g"), got = sold ?? made, size = sizeOf(text(p.quantity, 40)), whole = num(p.product_quantity, 0.1, 20_000) ?? size?.n ?? null;
  const unit = p.product_quantity_unit === "ml" || p.serving_quantity_unit === "ml" || size?.unit === "ml" ? "ml" : "g", serving = num(p.serving_quantity, 0.1, 3000);
  if (!name && !brand && !got) return null;
  return { code, name: name ? name[0].toUpperCase() + name.slice(1) : brand || "Packet", brand: brand.toLowerCase() === name.toLowerCase() ? "" : brand, per: got?.per ?? null, unit, serving, whole, from: "off", ...(made ? { made: true as const } : {}), ...(got?.blank.length ? { blank: got.blank } : {}) };
}

/** One you have saved, held to what each part can be. */
export function tidyPack(raw: unknown): Pack | null {
  const p = raw as Bag | null, code = codeOf(text(p?.code, 20)), name = text(p?.name, 60); if (!p || !code || !name) return null;
  const q = p.per as Bag | null, kcal = num(q?.kcal, 0, 950), g = (k: string) => r1(num(q?.[k], 0, 100) ?? 0), last = num(p.last, 0.1, 3000);
  const blank = (Array.isArray(p.blank) ? p.blank : []).filter((k): k is keyof Sums => ["protein", "carbs", "fat", "fibre"].includes(k as string));
  return { code, name, brand: text(p.brand, 40), per: kcal === null ? null : { kcal: Math.round(kcal), protein: g("protein"), carbs: g("carbs"), fat: g("fat"), fibre: g("fibre") }, unit: p.unit === "ml" ? "ml" : "g", serving: num(p.serving, 0.1, 3000), whole: num(p.whole, 0.1, 20_000), from: p.from === "you" ? "you" : "off", ...(p.made === true ? { made: true as const } : {}), ...(blank.length ? { blank } : {}), ...(last ? { last } : {}) };
}

/** What that much of it comes to, as a line for today. */
export function portion(p: Pack, amount: number): Read | null {
  if (!p.per || !(amount > 0) || amount > 3000) return null;
  const name = p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name;
  return { name: name.slice(0, 60), amount: `${r1(amount)} ${p.unit}`, ...times(p.per, amount / 100) };
}
/** The amounts worth a button: what you had last time, a serving, half the packet, all of it. */
export function amounts(p: Pack): { label: string; n: number }[] {
  const out: { label: string; n: number }[] = [], put = (label: string, n: number | null | undefined) => { if (n && n <= 3000 && !out.some((o) => Math.abs(o.n - n) < 0.5)) out.push({ label, n: r1(n) }); };
  put("Last time", p.last); put("One serving", p.serving); put("Whole packet", p.whole); put("Half of it", p.whole && p.whole / 2); put(`100 ${p.unit}`, 100);
  return out.slice(0, 4);
}
