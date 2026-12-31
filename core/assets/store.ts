import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { proxyFetch } from "@/infrastructure/http/fetch";
import { fetchQuote } from "@/infrastructure/markets/quotes";
import { trashRow } from "@/core/ops/trash";
import { getPositions } from "@/core/portfolio/store";
import { standing } from "@/core/portfolio/book";
import { tzDay } from "@/lib/config";
import { addMonths, dueOf, register, tidy, type Detail, type Item, type Marks, type Register } from "./index";

const TYPE = "asset.item", SNAP = "asset.snapshot";

export async function listItems(): Promise<Item[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE)
    .order("createdAt", { ascending: true }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r.payload as Detail), id: r.id as string }));
}

/* ── live prices ─────────────────────────────────────────────────────── */

const navs = new Map<string, { at: number; v: { nav: number; on: string; name: string } | null }>();
const TROY = 31.1034768;

async function navOf(code: string): Promise<{ nav: number; on: string; name: string } | null> {
  const hit = navs.get(code);
  if (hit && Date.now() - hit.at < (hit.v ? 6 : 0.1) * 3_600_000) return hit.v;
  let v = hit?.v ?? null;
  try {
    const r = await proxyFetch(`https://api.mfapi.in/mf/${encodeURIComponent(code)}/latest`, { signal: AbortSignal.timeout(7000) });
    const j = (await r.json()) as { meta?: { scheme_name?: string }; data?: { date?: string; nav?: string }[] };
    const nav = Number(j.data?.[0]?.nav);
    if (nav > 0) v = { nav, on: j.data![0].date ?? "", name: j.meta?.scheme_name ?? "" };
  } catch { /* the last one stands */ }
  navs.set(code, { at: Date.now(), v });
  return v;
}

/** Rupees for a gram of pure gold: the world price, before import duty, GST or making charges. */
export async function goldGram(): Promise<number | null> {
  const [oz, usd] = await Promise.all([fetchQuote("GC=F"), fetchQuote("INR=X")]);
  return oz && usd ? (oz.price * usd.price) / TROY : null;
}

async function marksFor(items: Item[]): Promise<Marks> {
  const codes = [...new Set(items.filter((x) => x.kind === "fund" && x.code).map((x) => x.code!))].slice(0, 40);
  const [gold, ...got] = await Promise.all([items.some((x) => x.kind === "gold") ? goldGram().catch(() => null) : null, ...codes.map(navOf)]);
  return { goldGram: gold, nav: new Map(codes.flatMap((c, i) => (got[i] ? [[c, got[i]] as const] : []))) };
}

export async function findFund(q: string): Promise<{ code: string; name: string }[]> {
  const r = await proxyFetch(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q.slice(0, 60))}`, { signal: AbortSignal.timeout(7000) });
  const j = (await r.json()) as { schemeCode?: number; schemeName?: string }[];
  // Direct growth plans first: they are what most people mean.
  const rank = (n: string) => (/direct/i.test(n) ? 0 : 2) + (/growth/i.test(n) ? 0 : 1);
  return (Array.isArray(j) ? j : []).filter((x) => x.schemeCode && x.schemeName).map((x) => ({ code: String(x.schemeCode), name: String(x.schemeName) }))
    .sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 12);
}

/* ── the register ────────────────────────────────────────────────────── */

export async function readRegister(): Promise<Register> {
  const items = await listItems();
  const { liveBalances } = await import("@/core/money/store");
  const [marks, book, live] = await Promise.all([marksFor(items), getPositions(), liveBalances(items)]);
  return register(items, standing(book), marks, tzDay(), Date.now(), live);
}

export async function history(): Promise<{ day: string; net: number }[]> {
  const { data } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", SNAP).order("createdAt", { ascending: false }).limit(730);
  return (data ?? []).map((r) => r.payload as { day: string; net: number }).filter((x) => x.day && Number.isFinite(x.net)).sort((a, b) => a.day.localeCompare(b.day));
}

/** One figure a day. The row's id is its day, so running twice corrects it. */
export async function snapshot(r: Register, day = tzDay()): Promise<void> {
  if (!r.items.length && !r.shares.count) return;
  // Part of a net worth on the record would read as a crash.
  if (r.shares.missing) return;
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert({ id: `${SNAP}.${day}`, userId: DEFAULT_USER_ID, type: SNAP, payload: { day, net: Math.round(r.net), own: Math.round(r.own), owed: Math.round(r.owed) } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

/** Things that charge every month in the spending log and aren't written down here. */
export async function unlisted(items: Item[]): Promise<{ name: string; amount: number }[]> {
  const { listExpenses } = await import("@/core/finance/expenses");
  const have = items.map((x) => x.name.toLowerCase());
  const seen = new Map<string, { name: string; amount: number }>();
  for (const e of await listExpenses(62).catch(() => [])) {
    const k = e.merchant.toLowerCase().trim();
    if ((e.recurring || e.category === "subscriptions") && !seen.has(k) && !have.some((h) => h.includes(k) || k.includes(h))) seen.set(k, { name: e.merchant, amount: e.amount });
  }
  return [...seen.values()].slice(0, 6);
}

export async function saveItem(raw: Record<string, unknown>): Promise<string> {
  const d = tidy(raw, tzDay());
  if (typeof d === "string") throw new Error(d);
  await ensureDefaultUser();
  const id = typeof raw.id === "string" && raw.id ? raw.id : null;
  // Money that is spent from remembers every figure it was given, and when.
  if (d.kind === "bank" || d.kind === "cash") {
    const was = id ? (await listItems()).find((x) => x.id === id) : undefined, at = new Date().toISOString();
    const same = was && was.value === d.value && raw.said !== true;
    Object.assign(d, same ? { asOf: was.asOf, at: was.at, marks: was.marks } : { at, marks: [...(was ? was.marks ?? [{ at: was.at ?? was.asOf, v: was.value ?? 0 }] : []), { at, v: d.value ?? 0 }].slice(-120) }, was?.main ? { main: true } : {});
  }
  if (id) {
    const { data, error } = await db.from("Event").update({ payload: d }).eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", TYPE).select("id");
    if (error || !data?.length) throw new Error(error?.message ?? "That is no longer here.");
    return id;
  }
  const made = crypto.randomUUID();
  const { error } = await db.from("Event").insert({ id: made, userId: DEFAULT_USER_ID, type: TYPE, payload: d });
  if (error) throw new Error(error.message);
  return made;
}

/** A service was done, or a renewal paid: move the date on rather than retype the thing. */
export async function settle(id: string): Promise<string> {
  const item = (await listItems()).find((x) => x.id === id);
  if (!item) throw new Error("That is no longer here.");
  const today = tzDay(), d: Partial<Detail> = {};
  const service = dueOf(item, today).find((x) => x.what === "service due");
  if (service) d.served = today;
  else if (item.kind === "insurance" && item.to) {
    const from = Date.parse(`${item.to}T00:00:00Z`);
    let n = 1;
    while (addMonths(from, n * (item.every || 12)) < Date.parse(`${today}T00:00:00Z`)) n++;
    d.to = new Date(addMonths(from, n * (item.every || 12))).toISOString().slice(0, 10);
  } else if (item.kind === "card") d.value = 0;
  else throw new Error("Nothing on this one to mark as done.");
  const { id: _, ...rest } = item;
  const { error } = await db.from("Event").update({ payload: { ...rest, ...d } }).eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (error) throw new Error(error.message);
  return service ? `Serviced today. ${item.name} is next due ${new Date(addMonths(Date.parse(`${today}T00:00:00Z`), item.every ?? 12)).toISOString().slice(0, 10)}.` : item.kind === "card" ? `${item.name} is paid off.` : `${item.name} now runs to ${d.to}.`;
}

export const dropItem = (id: string): Promise<boolean> => trashRow("Event", id);
