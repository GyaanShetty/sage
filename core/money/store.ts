import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import type { Item } from "@/core/assets";
import { poke } from "@/core/automation/poke";
import { addExpense, listExpenses } from "@/core/finance/expenses";
import { trashRow } from "@/core/ops/trash";
import { TZ, tzDay } from "@/lib/config";
import { rupees } from "@/lib/money";
import { balance, flowsOf, past, purse, readRupees, SOURCES, type Account, type Income, type Purse, type Source } from "./index";

/**
 * Money that is there, and what came in.
 *
 * An account is a bank balance or cash in hand on the Assets page. It is the
 * same row, so net worth and the budget can't disagree about it.
 */
const IN = "money.in", MOVE = "money.move";
interface Move { at: string; amount: number; from: string; to: string }

async function rowsOf<T>(type: string): Promise<(T & { id: string })[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", type).order("createdAt", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r.payload as T), id: r.id as string }));
}

export const listIncome = () => rowsOf<Omit<Income, "id">>(IN);
const listMoves = () => rowsOf<Move>(MOVE);

/** The assets that are money you can spend. The one that says so is the main one, or else the first bank. */
export function accountsIn(items: Item[]): Account[] {
  const list = items.filter((x) => x.kind === "bank" || x.kind === "cash"), main = list.find((x) => x.main) ?? list.find((x) => x.kind === "bank") ?? list[0];
  return list.map((x) => { const at = x.at ?? x.asOf, v = x.value ?? 0; return { id: x.id, name: x.name, kind: x.kind as "bank" | "cash", value: v, at, marks: x.marks?.length ? x.marks : [{ at, v }], main: x === main }; });
}

/** What each account holds now, for the net worth. */
export async function liveBalances(items: Item[]): Promise<Map<string, number>> {
  const accounts = accountsIn(items);
  if (!accounts.length) return new Map();
  const [ins, outs, moves] = await Promise.all([listIncome(), listExpenses(400), listMoves()]);
  const flows = flowsOf(accounts, ins, outs, moves, tzDay(), TZ);
  return new Map(accounts.map((a) => [a.id, balance(a, flows, TZ)]));
}

export async function readPurse(): Promise<Purse> {
  const { listItems } = await import("@/core/assets/store");
  const [items, ins, outs, moves] = await Promise.all([listItems(), listIncome(), listExpenses(400), listMoves()]);
  return purse(accountsIn(items), ins, outs, moves, tzDay(), TZ);
}

/** The balance at the end of each day, as far back as one was said. */
export async function balanceDays(days: number): Promise<{ day: string; v: number }[]> {
  const { listItems } = await import("@/core/assets/store");
  const [items, ins, outs, moves] = await Promise.all([listItems(), listIncome(), listExpenses(400), listMoves()]), accounts = accountsIn(items);
  return past(accounts, flowsOf(accounts, ins, outs, moves, tzDay(), TZ), tzDay(), Math.min(365, days), TZ);
}

const money = (raw: unknown, zero = false): number => {
  const n = readRupees(raw);
  if (n === null || n < 0 || (!zero && n === 0) || n > 1e11) throw new Error("That isn't an amount.");
  return n;
};
/** Today keeps its hour, so it falls the right side of a balance said this morning. */
const when = (raw: unknown): string => (typeof raw === "string" && /^\d{4}-\d\d-\d\d$/.test(raw) && raw !== tzDay() ? raw : typeof raw === "string" && raw.length > 10 && Number.isFinite(Date.parse(raw)) ? raw : new Date().toISOString());

export async function addIncome(raw: Record<string, unknown>): Promise<{ id: string; said: string }> {
  const amount = money(raw.amount), from = String(raw.from ?? "").trim().slice(0, 80), kind: Source = SOURCES.includes(raw.kind as Source) ? (raw.kind as Source) : "other", id = crypto.randomUUID();
  const payload: Omit<Income, "id"> = { amount, from: from || kind[0].toUpperCase() + kind.slice(1), kind, date: when(raw.date), repeats: raw.repeats === true, ...(typeof raw.account === "string" && raw.account ? { account: raw.account } : {}) };
  if (tzDay(payload.date) > tzDay()) throw new Error("That day hasn't come yet. Log it when it lands.");
  await ensureDefaultUser();
  const { error } = await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: IN, payload });
  if (error) throw new Error(error.message);
  poke("income");
  return { id, said: `${rupees(amount)} in from ${payload.from}.` };
}

export async function dropIncome(id: string): Promise<boolean> {
  const { data } = await db.from("Event").select("id").eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", IN);
  return data?.length ? trashRow("Event", id) : false;
}

/** Say what is in an account, or start one. `gap` is how far that is from what the log expected. */
export async function setBalance(raw: Record<string, unknown>): Promise<{ id: string; said: string; gap: number; at: string }> {
  const { listItems, saveItem } = await import("@/core/assets/store");
  const v = money(raw.amount, true), items = await listItems(), accounts = accountsIn(items), name = String(raw.name ?? "").trim().slice(0, 80), want = name.toLowerCase();
  const hit = accounts.find((a) => a.id === raw.id) ?? (raw.id ? undefined : want ? accounts.find((a) => a.name.toLowerCase() === want) ?? accounts.find((a) => a.name.toLowerCase().includes(want) || want.includes(a.name.toLowerCase())) : raw.kind ? undefined : accounts.find((a) => a.main));
  if (raw.id && !hit) throw new Error("That account is no longer here.");
  const was = hit ? (await liveBalances(items)).get(hit.id) ?? hit.value : null, item = hit && items.find((x) => x.id === hit.id);
  const id = await saveItem(item ? { ...item, value: v, name: name && raw.rename ? name : item.name, said: true } : { kind: raw.kind === "cash" || /\bcash|wallet\b/i.test(name) ? "cash" : "bank", name: name || "Bank account", value: v, said: true });
  const gap = was === null ? 0 : Math.round(v - was), at = new Date().toISOString();
  return { id, gap, at, said: was === null ? `${rupees(v)} to start from. It moves with what you log from here.` : Math.abs(gap) < 1 ? `${rupees(v)}, just as the log had it.` : `${rupees(v)}. The log expected ${rupees(was)}.` };
}

/** The difference, put down as spending. It is dated before the balance was said, so it isn't taken off twice. */
export async function logGap(amount: unknown, account: unknown, at: unknown): Promise<string> {
  const t = typeof at === "string" ? Date.parse(at) : NaN;
  return addExpense({ amount: money(amount), merchant: "Not written down", category: "other", date: new Date((Number.isFinite(t) ? t : Date.now()) - 60_000).toISOString(), recurring: false, source: "manual", ...(typeof account === "string" ? { account } : {}) });
}

export async function moveMoney(raw: Record<string, unknown>): Promise<string> {
  const { listItems } = await import("@/core/assets/store");
  const accounts = accountsIn(await listItems()), from = accounts.find((a) => a.id === raw.from), to = accounts.find((a) => a.id === raw.to), amount = money(raw.amount);
  if (!from || !to || from === to) throw new Error("Pick two accounts.");
  await ensureDefaultUser();
  const { error } = await db.from("Event").insert({ id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: MOVE, payload: { at: new Date().toISOString(), amount, from: from.id, to: to.id } satisfies Move });
  if (error) throw new Error(error.message);
  return `${rupees(amount)} moved from ${from.name} to ${to.name}.`;
}

/** Which account spending comes out of when it doesn't say. */
export async function setMain(id: unknown): Promise<string> {
  const { listItems } = await import("@/core/assets/store");
  const items = (await listItems()).filter((x) => x.kind === "bank" || x.kind === "cash"), hit = items.find((x) => x.id === id);
  if (!hit) throw new Error("That account is no longer here.");
  // The balances are said again as they stand, so nothing logged so far changes hands with the switch.
  const live = await liveBalances(items), at = new Date().toISOString();
  for (const x of items) {
    const { id: key, ...rest } = x, v = Math.round((live.get(key) ?? x.value ?? 0) * 100) / 100;
    const { error } = await db.from("Event").update({ payload: { ...rest, value: v, asOf: tzDay(), at, marks: [...(x.marks ?? [{ at: x.at ?? x.asOf, v: x.value ?? 0 }]), { at, v }].slice(-120), main: x === hit } }).eq("id", key).eq("userId", DEFAULT_USER_ID);
    if (error) throw new Error(error.message);
  }
  return `Spending comes out of ${hit.name} now.`;
}
