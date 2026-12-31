/**
 * Everything owned and everything owed, and the dates attached to it.
 *
 * Nineteen kinds of thing, one row each. Most are worth what a formula or a
 * live price says rather than what was typed: a deposit grows, a phone loses a
 * quarter of its value a year, gold follows gold, a loan shrinks with each
 * instalment. `worth` says which it used, so no figure is unexplained.
 *
 * Shares are not here. They live on the portfolio page and are read from it.
 */

export type Group = "cash" | "invested" | "things" | "owed" | "cover" | "regular";
export const GROUPS: { id: Group; title: string; about: string }[] = [
  { id: "cash", title: "Cash", about: "yours within days" },
  { id: "invested", title: "Invested", about: "growing, or meant to" },
  { id: "things", title: "Things", about: "with a warranty, a service date and a resale value" },
  { id: "owed", title: "Owed", about: "what comes off the total" },
  { id: "cover", title: "Cover", about: "pays out when something goes wrong" },
  { id: "regular", title: "Subscriptions", about: "leaves by itself" },
];

export interface Detail {
  kind: string; name: string;
  /** Which bank, insurer or shop. */
  where?: string;
  value?: number; cost?: number; rate?: number; monthly?: number; qty?: number; cover?: number;
  from?: string; to?: string; served?: string;
  /** Months between services, payments or renewals. */
  every?: number;
  day?: number; code?: string; purity?: number; note?: string;
  /** When the figure typed in was true. */
  asOf: string;
  /** For money that moves: the moment it was said, every time it was said, and whether spending comes out of it. */
  at?: string; marks?: { at: string; v: number }[]; main?: boolean;
}
export interface Item extends Detail { id: string }

export type FieldKey = Exclude<keyof Detail, "kind" | "asOf" | "at" | "marks" | "main">;
export interface Field { key: FieldKey; label: string; type: "money" | "number" | "rate" | "date" | "text" | "pick" | "fund"; need?: boolean; hint?: string; options?: [number, string][]; otherwise?: number }
export interface Kind { id: string; label: string; group: Group; fields: Field[] }

const OFTEN: [number, string][] = [[1, "Every month"], [3, "Every 3 months"], [6, "Every 6 months"], [12, "Every year"]];
const WHERE = (hint: string): Field => ({ key: "where", label: "Where", type: "text", hint });

export const KINDS: Kind[] = [
  { id: "bank", label: "Bank balance", group: "cash", fields: [{ key: "value", label: "Balance", type: "money", need: true }, WHERE("Which bank")] },
  { id: "cash", label: "Cash in hand", group: "cash", fields: [{ key: "value", label: "Amount", type: "money", need: true }, WHERE("Wallet, drawer")] },
  { id: "lent", label: "Money lent", group: "cash", fields: [{ key: "value", label: "Amount", type: "money", need: true }, WHERE("Who has it"), { key: "to", label: "Due back", type: "date" }] },
  { id: "fd", label: "Fixed deposit", group: "invested", fields: [{ key: "value", label: "Put in", type: "money", need: true }, { key: "rate", label: "Rate", type: "rate", need: true }, { key: "from", label: "Opened", type: "date", need: true }, { key: "to", label: "Matures", type: "date", need: true }, WHERE("Which bank")] },
  { id: "rd", label: "Recurring deposit", group: "invested", fields: [{ key: "monthly", label: "Each month", type: "money", need: true }, { key: "rate", label: "Rate", type: "rate", need: true }, { key: "from", label: "Started", type: "date", need: true }, { key: "to", label: "Matures", type: "date", need: true }, WHERE("Which bank")] },
  { id: "pf", label: "PPF, EPF or NPS", group: "invested", fields: [{ key: "value", label: "Balance", type: "money", need: true }, { key: "rate", label: "Rate", type: "rate", hint: "Leave out for NPS" }, WHERE("PPF, EPF, NPS")] },
  { id: "fund", label: "Mutual fund", group: "invested", fields: [{ key: "code", label: "Scheme", type: "fund", need: true }, { key: "qty", label: "Units", type: "number", need: true }, { key: "cost", label: "Put in so far", type: "money" }, { key: "monthly", label: "SIP a month", type: "money" }] },
  { id: "bond", label: "Bond", group: "invested", fields: [{ key: "value", label: "Face value", type: "money", need: true }, { key: "rate", label: "Coupon", type: "rate" }, { key: "to", label: "Matures", type: "date" }, WHERE("Issuer")] },
  { id: "gold", label: "Gold", group: "invested", fields: [{ key: "qty", label: "Grams", type: "number", need: true }, { key: "purity", label: "Purity", type: "pick", options: [[24, "24 carat"], [22, "22 carat"], [18, "18 carat"]], otherwise: 22 }, { key: "cost", label: "Paid", type: "money" }, WHERE("Locker, home, bond")] },
  { id: "property", label: "Property", group: "invested", fields: [{ key: "value", label: "Worth today", type: "money", need: true }, { key: "cost", label: "Paid", type: "money" }, { key: "from", label: "Bought", type: "date" }, WHERE("Address or area")] },
  { id: "device", label: "Device or appliance", group: "things", fields: [{ key: "cost", label: "Paid", type: "money", need: true }, { key: "from", label: "Bought", type: "date", need: true }, { key: "to", label: "Warranty ends", type: "date" }, { key: "rate", label: "Loses a year", type: "rate", otherwise: 25 }, { key: "every", label: "Service", type: "pick", options: [[0, "Never"], ...OFTEN.slice(1)], otherwise: 0 }, { key: "served", label: "Last serviced", type: "date" }, { key: "code", label: "Serial number", type: "text" }, WHERE("Shop, or where it lives")] },
  { id: "vehicle", label: "Vehicle", group: "things", fields: [{ key: "cost", label: "Paid", type: "money", need: true }, { key: "from", label: "Bought", type: "date", need: true }, { key: "rate", label: "Loses a year", type: "rate", otherwise: 15 }, { key: "every", label: "Service", type: "pick", options: [[0, "Never"], ...OFTEN.slice(1)], otherwise: 6 }, { key: "served", label: "Last serviced", type: "date" }, { key: "to", label: "PUC ends", type: "date" }, { key: "code", label: "Number plate", type: "text" }] },
  { id: "other", label: "Something else", group: "things", fields: [{ key: "value", label: "Worth today", type: "money", need: true }, { key: "cost", label: "Paid", type: "money" }, { key: "from", label: "Bought", type: "date" }, { key: "to", label: "Warranty ends", type: "date" }, WHERE("Where it is")] },
  { id: "loan", label: "Loan", group: "owed", fields: [{ key: "value", label: "Borrowed", type: "money", need: true }, { key: "rate", label: "Rate", type: "rate", need: true }, { key: "monthly", label: "EMI", type: "money", need: true }, { key: "from", label: "First EMI", type: "date", need: true }, WHERE("Lender")] },
  { id: "card", label: "Credit card", group: "owed", fields: [{ key: "value", label: "Owed now", type: "money", need: true }, { key: "day", label: "Bill due on day", type: "number", hint: "1 to 31" }, { key: "cover", label: "Limit", type: "money" }, WHERE("Which bank")] },
  { id: "debt", label: "Money borrowed", group: "owed", fields: [{ key: "value", label: "Amount", type: "money", need: true }, WHERE("Who from"), { key: "to", label: "Pay back by", type: "date" }] },
  { id: "insurance", label: "Insurance", group: "cover", fields: [{ key: "cover", label: "Covers", type: "money", need: true }, { key: "monthly", label: "Premium", type: "money", need: true }, { key: "every", label: "Paid", type: "pick", options: OFTEN, otherwise: 12 }, { key: "to", label: "Renews", type: "date", need: true }, { key: "code", label: "Policy number", type: "text" }, WHERE("Insurer")] },
  { id: "sub", label: "Subscription", group: "regular", fields: [{ key: "monthly", label: "Costs", type: "money", need: true }, { key: "every", label: "Paid", type: "pick", options: OFTEN, otherwise: 1 }, { key: "to", label: "Next charge", type: "date", need: true }, WHERE("Card or account it goes from")] },
];
export const kindAt = (id: string): Kind | undefined => KINDS.find((k) => k.id === id);

/** What the outside world says, when it answers. */
export interface Marks { goldGram: number | null; nav: Map<string, { nav: number; on: string; name: string }> }
export const NO_MARKS: Marks = { goldGram: null, nav: new Map() };

const DAY = 86_400_000;
const at = (d: string | undefined): number => (d ? Date.parse(d.length === 10 ? `${d}T00:00:00Z` : d) : NaN);
const years = (a: number, b: number): number => Math.max(0, b - a) / (365.25 * DAY);
/** Whole months from one day to another. */
export function monthsBetween(a: number, b: number): number {
  if (!(b > a)) return 0;
  const x = new Date(a), y = new Date(b);
  return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0);
}
/** The same day `n` months on, or the last day of a shorter month. */
export function addMonths(t: number, n: number): number {
  const d = new Date(t), day = d.getUTCDate();
  const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  return Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), Math.min(day, new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate()));
}

/** What is left on a loan after `n` instalments. */
export function outstanding(borrowed: number, rate: number, emi: number, n: number): number {
  const i = rate / 1200;
  const left = i ? borrowed * (1 + i) ** n - (emi * ((1 + i) ** n - 1)) / i : borrowed - emi * n;
  return Math.max(0, left);
}
/** How many instalments clear it, or null if they never do. */
export function instalments(borrowed: number, rate: number, emi: number): number | null {
  const i = rate / 1200;
  if (!i) return emi > 0 ? Math.ceil(borrowed / emi) : null;
  if (emi <= borrowed * i) return null;
  return Math.ceil(-Math.log(1 - (borrowed * i) / emi) / Math.log(1 + i) - 1e-9);
}

export interface Worth { now: number; cost: number | null; how: string }

/** Rupees it is worth today. What is owed comes back negative; cover and subscriptions are worth nothing. */
export function worth(x: Detail, marks: Marks = NO_MARKS, now = Date.now()): Worth {
  const v = x.value ?? 0, r = (x.rate ?? 0) / 100, cost = x.cost ?? null;
  switch (x.kind) {
    case "fd": {
      const end = Math.min(now, at(x.to) || now);
      return { now: v * (1 + r / 4) ** (4 * years(at(x.from), end)), cost: v, how: now >= at(x.to) ? "Matured" : `${x.rate}% compounded each quarter` };
    }
    case "rd": {
      const start = at(x.from), n = now >= start ? monthsBetween(start, Math.min(now, at(x.to) || now)) + 1 : 0, last = Math.min(now, at(x.to) || now);
      let total = 0;
      for (let i = 0; i < n; i++) total += (x.monthly ?? 0) * (1 + r / 4) ** (4 * years(addMonths(start, i), last));
      return { now: total, cost: (x.monthly ?? 0) * n, how: `${n} instalment${n === 1 ? "" : "s"} at ${x.rate}%` };
    }
    case "pf": return { now: v * (1 + r) ** years(at(x.asOf), now), cost: null, how: r ? `Grown at ${x.rate}% since you typed it` : "As you typed it" };
    case "fund": {
      const m = x.code ? marks.nav.get(x.code) : undefined;
      return m ? { now: (x.qty ?? 0) * m.nav, cost, how: `NAV ₹${m.nav.toFixed(2)} on ${m.on}` } : { now: cost ?? 0, cost, how: "Today's NAV didn't arrive, so this is what you put in" };
    }
    case "gold": {
      const g = (x.qty ?? 0) * ((x.purity ?? 24) / 24);
      return marks.goldGram ? { now: g * marks.goldGram, cost, how: `₹${Math.round(marks.goldGram).toLocaleString("en-IN")} a gram, world price before duty` } : { now: cost ?? 0, cost, how: "No gold price just now, so this is what you paid" };
    }
    case "device": case "vehicle": {
      const c = x.cost ?? 0, y = years(at(x.from), now);
      return { now: Math.max(c * 0.05, c * (1 - Math.min(0.95, r || (x.kind === "vehicle" ? 0.15 : 0.25))) ** y), cost: c, how: `Loses ${x.rate ?? (x.kind === "vehicle" ? 15 : 25)}% a year` };
    }
    case "loan": {
      const n = now >= at(x.from) ? monthsBetween(at(x.from), now) + 1 : 0, all = instalments(v, x.rate ?? 0, x.monthly ?? 0);
      return { now: -outstanding(v, x.rate ?? 0, x.monthly ?? 0, n), cost: null, how: all === null ? "The EMI doesn't cover the interest" : `${Math.max(0, all - n)} instalments left` };
    }
    case "card": case "debt": return { now: -v, cost: null, how: "As you typed it" };
    case "insurance": case "sub": return { now: 0, cost: null, how: "" };
    default: return { now: v, cost, how: "As you typed it" };
  }
}

/** Rupees a month that leave by themselves. */
export function perMonth(x: Detail, now = Date.now()): number {
  if (x.kind === "sub" || x.kind === "insurance") return (x.monthly ?? 0) / (x.every || 1);
  if (x.kind === "loan") return worth(x, NO_MARKS, now).now < 0 ? x.monthly ?? 0 : 0;
  if (x.kind === "rd") return now < at(x.to) ? x.monthly ?? 0 : 0;
  return x.kind === "fund" ? x.monthly ?? 0 : 0;
}

export interface Due { item: string; name: string; what: string; on: string; days: number; amount?: number; late: boolean }

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** "in 5 days", "today", "3 days ago". */
export const sayDays = (d: number): string => (d === 0 ? "today" : d === 1 ? "tomorrow" : d > 0 ? (d < 60 ? `in ${d} days` : `in ${Math.round(d / 30.4)} months`) : d === -1 ? "yesterday" : -d < 60 ? `${-d} days ago` : `${plural(Math.round(-d / 30.4), "month")} ago`);

/** The next date on something, if it has one. `today` is a plain day, YYYY-MM-DD. */
export function dueOf(x: Item, today: string): Due[] {
  const t0 = at(today), out: Due[] = [];
  const add = (what: string, t: number, amount?: number, past = false) => {
    if (!Number.isFinite(t)) return;
    const days = Math.round((t - t0) / DAY);
    if (days < 0 && !past) return;
    out.push({ item: x.id, name: x.name, what, on: iso(t), days, late: days < 0, ...(amount ? { amount } : {}) });
  };
  const next = (t: number, every: number) => { let n = 0; while (n < 1200 && addMonths(t, n * every) < t0) n++; return addMonths(t, n * every); };
  switch (x.kind) {
    case "fd": case "rd": case "bond": add("matures", at(x.to), Math.round(worth(x, NO_MARKS, at(x.to)).now)); break;
    case "device": case "other": add("warranty ends", at(x.to)); break;
    // An expired pollution certificate is still a fine waiting to happen.
    case "vehicle": add("PUC ends", at(x.to), undefined, true); break;
    case "insurance": add("renews", at(x.to), x.monthly, true); break;
    case "sub": if (x.every) add("charges", next(at(x.to), x.every), x.monthly); break;
    case "lent": add("due back", at(x.to), x.value, true); break;
    case "debt": add("to pay back", at(x.to), x.value, true); break;
    case "card": {
      if (!x.day || !x.value) break;
      const d = new Date(t0), in0 = (m: number) => { const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m + 1, 0)).getUTCDate(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, Math.min(x.day!, end)); };
      add("bill due", in0(0) >= t0 ? in0(0) : in0(1), x.value);
      break;
    }
    case "loan": { const left = -worth(x, NO_MARKS, t0).now; if (left > 0) add("EMI", next(at(x.from), 1), Math.min(x.monthly ?? 0, Math.round(left))); break; }
  }
  if ((x.kind === "device" || x.kind === "vehicle") && x.every) add("service due", addMonths(at(x.served) || at(x.from), x.every), undefined, true);
  return out;
}

/** Whether a date is worth raising. EMIs and small charges look after themselves. */
export const worthSaying = (d: Due): boolean => (d.what === "EMI" || d.what === "charges" ? d.days <= 2 && (d.amount ?? 0) >= 1000 : d.days <= 14);

export interface Tower { id: string; name: string; group: Group; now: number; days: number | null; late: boolean }
export interface Register {
  items: (Item & { worth: Worth; due: Due[] })[];
  /** `atCost` is how many had no price today and stand at what was paid, `missing` how many are in no figure at all. */
  shares: { now: number; cost: number; count: number; atCost?: number; missing?: number };
  own: number; owed: number; net: number; monthly: number; cover: number;
  byGroup: Record<Group, number>;
  due: Due[];
}

export function register(items: Item[], shares: Register["shares"], marks: Marks, today: string, now = Date.now(), /** Money that has moved since it was typed in. */ live: ReadonlyMap<string, number> = new Map()): Register {
  const list = items.map((x) => {
    const w = worth(x, marks, now), n = live.get(x.id);
    return { ...x, worth: n === undefined || Math.abs(n - w.now) < 1 ? w : { ...w, now: n, how: "What you said, and what has been logged since" }, due: dueOf(x, today) };
  });
  const byGroup: Register["byGroup"] = { cash: 0, invested: shares.now, things: 0, owed: 0, cover: 0, regular: 0 };
  for (const x of list) { const g = kindAt(x.kind)?.group; if (g) byGroup[g] += x.worth.now; }
  const own = byGroup.cash + byGroup.invested + byGroup.things, owed = -byGroup.owed;
  return {
    items: list.sort((a, b) => Math.abs(b.worth.now) - Math.abs(a.worth.now) || a.name.localeCompare(b.name)),
    shares, own, owed, net: own - owed, byGroup,
    monthly: items.reduce((a, x) => a + perMonth(x, now), 0),
    cover: items.filter((x) => x.kind === "insurance" && at(x.to) >= at(today)).reduce((a, x) => a + (x.cover ?? 0), 0),
    due: list.flatMap((x) => x.due).sort((a, b) => a.days - b.days),
  };
}

/** Clean what a form or the assistant sent. A sentence when it can't be used. */
export function tidy(raw: Record<string, unknown>, today: string): Detail | string {
  const k = kindAt(String(raw.kind ?? ""));
  if (!k) return "Pick what kind of thing it is.";
  const name = String(raw.name ?? "").trim().slice(0, 80);
  if (!name) return "Give it a name.";
  const out: Record<string, unknown> = { kind: k.id, name, asOf: today };
  for (const f of k.fields) {
    const v = raw[f.key];
    const blank = v === undefined || v === null || v === "";
    if (blank) {
      if (f.need) return `${f.label}: fill that in.`;
      if (f.otherwise !== undefined) out[f.key] = f.otherwise;
      continue;
    }
    if (f.type === "text" || f.type === "fund") { out[f.key] = String(v).trim().slice(0, 120); continue; }
    if (f.type === "date") {
      if (!/^\d{4}-\d\d-\d\d$/.test(String(v)) || !Number.isFinite(at(String(v)))) return `${f.label} isn't a date.`;
      out[f.key] = String(v); continue;
    }
    const n = Number(String(v).replace(/[₹,\s%]/g, ""));
    if (!Number.isFinite(n) || n < 0 || n > 1e13) return `${f.label} isn't a number.`;
    if (f.type === "rate" && n > 100) return `${f.label} is a percentage.`;
    out[f.key] = n;
  }
  if (out.day !== undefined && ((out.day as number) < 1 || (out.day as number) > 31)) return "The day is between 1 and 31.";
  if (["fd", "rd"].includes(k.id) && at(out.to as string) <= at(out.from as string)) return "It matures before it was opened.";
  if (typeof raw.note === "string" && raw.note.trim()) out.note = raw.note.trim().slice(0, 500);
  return out as unknown as Detail;
}
