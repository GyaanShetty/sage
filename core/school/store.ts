import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { fetchCandles, NIFTY, onNse } from "@/infrastructure/markets/candles";
import { fetchQuote } from "@/infrastructure/markets/quotes";
import { cut, eye, POOL, type Blind, type Eye, type Guess } from "./blind";
import { lessonAt } from "./course";
import { heldOf, progress, type Check, type Held } from "./memory";
import { account, refuse, type Account, type Trade } from "./practice";

const CHECK = "school.check", TRADE = "school.trade", GUESS = "school.guess";

async function rows<T>(type: string): Promise<(T & { id: string })[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", type)
    .order("createdAt", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r.payload as T), id: r.id as string }));
}

async function keep(type: string, payload: object): Promise<void> {
  await ensureDefaultUser();
  const { error } = await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type, payload });
  if (error) throw new Error(error.message);
}

export interface Progressed { held: Held[]; learned: number; total: number; due: string[]; next: string | null; days: number; eye: Eye | null }

export async function readProgress(): Promise<Progressed> {
  const [checks, guesses] = await Promise.all([rows<Check>(CHECK), rows<Guess>(GUESS)]);
  const known = checks.filter((c) => lessonAt(c.lesson)), held = heldOf(known), p = progress(held, known);
  return { held: [...held.values()], learned: p.learned, total: p.total, due: p.due.map((l) => l.id), next: p.next?.id ?? null, days: p.days, eye: eye(guesses) };
}

export async function saveCheck(lesson: string, right: number): Promise<Progressed> {
  const l = lessonAt(lesson);
  if (!l) throw new Error("No such lesson");
  await keep(CHECK, { lesson, right: Math.max(0, Math.min(l.ask.length, Math.round(right))), of: l.ask.length, at: new Date().toISOString() } satisfies Check);
  return readProgress();
}

/* ── blind charts ────────────────────────────────────────────────────── */

export async function dealBlind(): Promise<Blind | null> {
  // A second and third draw, because one name failing to load is not a reason to stop.
  for (let i = 0; i < 3; i++) {
    const symbol = POOL[Math.floor(Math.random() * POOL.length)];
    const h = await fetchCandles(onNse(symbol), "5y", "1d");
    const b = h && cut(symbol, h.candles, Math.random());
    if (b) return b;
  }
  return null;
}

export async function saveGuess(g: Omit<Guess, "at">): Promise<Eye | null> {
  await keep(GUESS, { ...g, sure: Math.min(0.99, Math.max(0.5, g.sure)), at: new Date().toISOString() } satisfies Guess);
  return eye(await rows<Guess>(GUESS));
}

/* ── the practice account ────────────────────────────────────────────── */

async function tradesSinceStart(): Promise<Trade[]> {
  const all = await rows<Trade & { reset?: boolean }>(TRADE), from = all.findIndex((t) => t.reset);
  return from < 0 ? all : all.slice(0, from);
}

export async function readAccount(): Promise<Account> {
  const trades = await tradesSinceStart();
  const net = new Map<string, number>();
  for (const t of trades) net.set(t.symbol, (net.get(t.symbol) ?? 0) + (t.side === "buy" ? t.qty : -t.qty));
  const open = [...net].filter(([, q]) => q > 0).map(([s]) => s);
  const [nifty, ...quotes] = await Promise.all([trades.length ? fetchQuote(NIFTY) : null, ...open.map((s) => fetchQuote(onNse(s)))]);
  return account(trades, new Map(open.flatMap((s, i) => (quotes[i] ? [[s, quotes[i].price] as const] : []))), nifty?.price ?? null);
}

/** The price is read here, not taken from the page: it is the one thing that has to be real. */
export async function trade(t: { side: "buy" | "sell"; symbol: string; qty: number; why: string }): Promise<{ ok: true; price: number; account: Account } | { ok: false; error: string }> {
  const [quote, nifty, now] = await Promise.all([fetchQuote(onNse(t.symbol)), fetchQuote(NIFTY), readAccount()]);
  if (!quote || quote.currency !== "INR") return { ok: false, error: `No NSE price for ${t.symbol} right now.` };
  const no = refuse({ ...t, price: quote.price }, now);
  if (no) return { ok: false, error: no };
  await keep(TRADE, { side: t.side, symbol: t.symbol, qty: t.qty, price: quote.price, why: t.why.trim().slice(0, 400), nifty: nifty?.price ?? null, at: new Date().toISOString() } satisfies Omit<Trade, "id">);
  return { ok: true, price: quote.price, account: await readAccount() };
}

export async function startAgain(): Promise<Account> {
  await keep(TRADE, { reset: true, at: new Date().toISOString() });
  return readAccount();
}
