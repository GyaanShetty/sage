import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { assertPublicHttpUrl, proxyFetch } from "@/infrastructure/http/fetch";
import { repoFacts } from "@/infrastructure/integrations/github";
import { trashRow } from "@/core/ops/trash";
import {
  card, KEEP_PINGS, LANES, REASONS, repoName, SORTS, STAGES, WHATS,
  type Card, type Lane, type Move, type Ping, type Product, type Reason, type Sort, type Stage, type What, type Work,
} from "./index";

const DEF = "product.def", WORK = "product.work", MOVE = "product.move", WATCH = "product.watch";
const watchId = (id: string) => `${WATCH}.${id}`;

async function rows<T>(type: string, limit: number): Promise<(T & { id: string })[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", type)
    .order("createdAt", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...(r.payload as T), id: r.id as string }));
}

export const listProducts = (): Promise<Product[]> => rows<Omit<Product, "id">>(DEF, 100);

/** `facts` asks GitHub about each repository, which the summary can do without. */
export async function readCards(facts = true): Promise<Card[]> {
  const [defs, work, moves, watch] = await Promise.all([listProducts(), rows<Omit<Work, "id">>(WORK, 1000), rows<Omit<Move, "id">>(MOVE, 1000), rows<{ pings?: Ping[] }>(WATCH, 100)]);
  const pings = new Map(watch.map((w) => [w.id, w.pings ?? []]));
  const repos = await Promise.all(defs.map((p) => (facts && p.repo ? repoFacts(p.repo).catch(() => null) : null)));
  const order = (s: Stage) => ["live", "building", "idea", "paused", "retired"].indexOf(s);
  return defs.map((p, i) => card(p, work, moves, pings.get(watchId(p.id)) ?? [], repos[i]))
    .sort((a, b) => Number(b.flags.some((f) => f.late)) - Number(a.flags.some((f) => f.late)) || order(a.stage) - order(b.stage) || a.name.localeCompare(b.name));
}

async function put(type: string, payload: object, id?: string): Promise<string> {
  if (id) {
    const { data, error } = await db.from("Event").update({ payload }).eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", type).select("id");
    if (error || !data?.length) throw new Error(error?.message ?? "That is no longer here.");
    return id;
  }
  await ensureDefaultUser();
  const made = crypto.randomUUID();
  const { error } = await db.from("Event").insert({ id: made, userId: DEFAULT_USER_ID, type, payload });
  if (error) throw new Error(error.message);
  return made;
}
async function had<T>(type: string, id: string): Promise<T> {
  const { data } = await db.from("Event").select("payload").eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", type).maybeSingle();
  if (!data) throw new Error("That is no longer here.");
  return data.payload as T;
}

const text = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);
const count = (v: unknown, what: string): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(String(v).replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 1e10) throw new Error(`${what} isn't a number.`);
  return n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], otherwise: T): T => (list.includes(v as T) ? (v as T) : otherwise);
const three = (v: unknown) => Math.min(3, Math.max(1, Math.round(Number(v) || 2)));

export async function saveProduct(raw: Record<string, unknown>): Promise<string> {
  const id = text(raw.id, 60), was = id ? await had<Omit<Product, "id">>(DEF, id) : null;
  const name = text(raw.name, 60);
  if (!name) throw new Error("Give it a name.");
  let url = text(raw.url, 300);
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (url) { try { assertPublicHttpUrl(url); } catch { throw new Error("That address can't be reached from here."); } }
  const typed = text(raw.repo, 200), repo = typed ? repoName(typed) : undefined;
  if (repo === null) throw new Error("A repository looks like owner/name.");
  return put(DEF, {
    name, sort: oneOf<Sort>(raw.sort, SORTS.map((s) => s.id), "app"), stage: oneOf<Stage>(raw.stage, STAGES, "live"), about: text(raw.about, 300), url, repo,
    price: count(raw.price, "Price"), cost: count(raw.cost, "Cost"), reorder: count(raw.reorder, "Reorder level"), at: was?.at ?? new Date().toISOString(),
  }, id);
}

export async function saveWork(raw: Record<string, unknown>): Promise<string> {
  const id = text(raw.id, 60), was = id ? await had<Omit<Work, "id">>(WORK, id) : null, now = new Date().toISOString();
  const title = text(raw.title, 200) ?? was?.title, product = was?.product ?? text(raw.product, 60);
  if (!title || !product) throw new Error("Say what it is.");
  if (!was) await had(DEF, product);
  const what = oneOf<What>(raw.what ?? was?.what, WHATS, "idea"), lane = what === "release" ? "done" : oneOf<Lane>(raw.lane ?? was?.lane, LANES, "next");
  return put(WORK, {
    product, what, title, lane, gain: three(raw.gain ?? was?.gain), effort: three(raw.effort ?? was?.effort),
    version: text(raw.version, 30) ?? was?.version, at: was?.at ?? now, done: lane === "done" ? was?.done ?? now : undefined,
  }, id);
}

export async function saveMove(raw: Record<string, unknown>): Promise<string> {
  const product = text(raw.product, 60);
  if (!product) throw new Error("Which product?");
  const p = await had<Omit<Product, "id">>(DEF, product), reason = oneOf<Reason>(raw.reason, REASONS, "sale");
  const n = Math.round(count(raw.qty, "How many") ?? 0);
  let qty = reason === "sale" ? -n : n;
  if (reason === "count") {
    // "There are 12 on the shelf" is a correction of whatever the sums say.
    const moves = (await rows<Omit<Move, "id">>(MOVE, 1000)).filter((m) => m.product === product);
    qty = n - moves.reduce((a, m) => a + m.qty, 0);
    if (!qty) throw new Error("That is what it already says.");
  } else if (n < 1) throw new Error("How many?");
  return put(MOVE, { product, reason, qty, price: count(raw.price, "Price") ?? (reason === "sale" || reason === "return" ? p.price : undefined), note: text(raw.note, 200), at: new Date().toISOString() });
}

/** The product goes to the trash. Its rows stay, unread, and come back with it. */
export const dropAny = (id: string): Promise<boolean> => trashRow("Event", id);

/* ── is it up ────────────────────────────────────────────────────────── */

export async function ping(url: string): Promise<Ping> {
  const at = new Date().toISOString(), from = Date.now();
  try {
    assertPublicHttpUrl(url);
    // Not followed: a redirect is an answer, and following one could lead inside.
    const r = await proxyFetch(url, { redirect: "manual", signal: AbortSignal.timeout(9000), headers: { "user-agent": "Mozilla/5.0 (uptime check)" } });
    void r.body?.cancel().catch(() => {});
    return { at, up: r.status < 500 && r.status !== 404 && r.status !== 410, ms: Date.now() - from, status: r.status };
  } catch { return { at, up: false, ms: Date.now() - from, status: 0 }; }
}

export interface Looked { product: Product; now: Ping; was: Ping | null }

/** Look at every live address, or one, and keep the last two days. */
export async function look(only?: string): Promise<Looked[]> {
  const list = (await listProducts()).filter((p) => p.url && (only ? p.id === only : p.stage === "live"));
  return Promise.all(list.map(async (p): Promise<Looked> => {
    let now = await ping(p.url!);
    // One failed look is a blip. Two in a row is worth waking somebody for.
    if (!now.up) { await new Promise((r) => setTimeout(r, 2500)); now = await ping(p.url!); }
    const { data } = await db.from("Event").select("payload").eq("id", watchId(p.id)).eq("userId", DEFAULT_USER_ID).maybeSingle();
    const before = ((data?.payload as { pings?: Ping[] } | undefined)?.pings ?? []).slice(-KEEP_PINGS + 1);
    const { error } = await db.from("Event").upsert({ id: watchId(p.id), userId: DEFAULT_USER_ID, type: WATCH, payload: { name: p.name, pings: [...before, now] } }, { onConflict: "id" });
    if (error) throw new Error(error.message);
    return { product: p, now, was: before[before.length - 1] ?? null };
  }));
}
