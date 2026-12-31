import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { keyStorageAvailable, seal, sign, unseal } from "@/core/ops/keys";
import { timingSafeEqual } from "@/lib/security";
import { appOf, EMAIL, isApp, readFields, type AppId, type Link } from "./apps";
import { reach } from "./reach";
import { bot, callFor, checkFor, plain, sayRefusal, type Out } from "./send";

/** Sealed like the AI keys are, and left out of the backup for the same reason. */
const TYPE = "ops.connection";
interface Kept { app: AppId; name: string; hint: string; sealed: string; open?: string; lastOkAt?: string; lastError?: string }
type Creds = Record<string, string>;

const read = (k: Kept): Creds | null => { const raw = unseal(k.sealed); if (!raw) return null; try { return JSON.parse(raw) as Creds; } catch { return null; } };
const shown = (id: string, k: Kept): Link => {
  const c = keyStorageAvailable() ? read(k) : null, ready = !!c && (k.app !== "telegram" || !!c.chat);
  return { id, app: k.app, name: k.name, hint: k.hint, ready, readable: !!c, ...(k.app === "telegram" && c && !c.chat ? { open: k.open } : {}), ...(k.lastOkAt ? { lastOkAt: k.lastOkAt } : {}), ...(k.lastError ? { lastError: k.lastError } : {}) };
};
async function rows(id?: string): Promise<{ id: string; k: Kept }[]> {
  let q = db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE);
  if (id) q = q.eq("id", id);
  const { data, error } = await q.order("createdAt", { ascending: true }).limit(60);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id as string, k: r.payload as Kept })).filter((r) => isApp(r.k?.app));
}
const write = (id: string, k: Kept) => db.from("Event").update({ payload: k }).eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", TYPE);

/** Everywhere something can be sent: what was connected here, and your own inbox if Google is signed in. */
export async function listLinks(): Promise<Link[]> {
  const [mine, { data: google }] = await Promise.all([rows(), db.from("Integration").select("provider").eq("userId", DEFAULT_USER_ID).eq("provider", "google").eq("status", "active").maybeSingle()]);
  return [...(google ? [{ id: EMAIL, app: EMAIL, name: "Email me", hint: "through Google", ready: true, readable: true } satisfies Link] : []), ...mine.map((r) => shown(r.id, r.k))];
}

export type Joined = { ok: true; link: Link } | { ok: false; error: string };
/** Tries the key before keeping it, so a wrong paste is found out now and not at three in the morning. */
export async function join(app: AppId, given: Record<string, unknown>, home: string): Promise<Joined> {
  if (!keyStorageAvailable()) return { ok: false, error: "Set KEY_SECRET in the environment first. SAGE won't keep a key it can't lock away." };
  const got = readFields(app, given);
  if (!got.ok) return got;
  const a = appOf(app), id = crypto.randomUUID(), creds: Creds = { ...got.creds };
  const r = await reach(checkFor(app, creds));
  if (r.status < 200 || r.status >= 300) return { ok: false, error: r.refused ?? sayRefusal(app, r.status, a.name) };
  const k: Kept = { app, name: a.name, hint: hintFor(app, creds, r.body), sealed: "" };
  if (app === "telegram") {
    if (!home.startsWith("https://")) return { ok: false, error: "Telegram can only reach SAGE at its public address. Connect it from the live site." };
    const user = (r.body?.result as { username?: string } | undefined)?.username;
    if (!user) return { ok: false, error: "Telegram didn't recognise that token." };
    const set = await reach(bot(creds.token, "setWebhook", { url: `${home}/api/webhook/telegram/${id}`, secret_token: sign(`telegram:${id}`), allowed_updates: ["message"], drop_pending_updates: true }));
    if (set.body?.ok !== true) return { ok: false, error: "Telegram accepted the token but not SAGE's address. Try again in a minute." };
    k.open = `https://t.me/${user}?start=${sign(`pair:${id}`)}`;
  } else k.lastOkAt = new Date().toISOString();
  k.sealed = seal(JSON.stringify(creds));
  await ensureDefaultUser();
  const { error } = await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: TYPE, payload: k });
  return error ? { ok: false, error: "Couldn't keep it. Try again." } : { ok: true, link: shown(id, k) };
}

function hintFor(app: AppId, c: Creds, body: Record<string, unknown> | null): string {
  if (app === "telegram") return `@${(body?.result as { username?: string } | undefined)?.username ?? "bot"}`;
  if (app === "discord") return String(body?.name ?? "a channel").slice(0, 60);
  if (app === "github") return c.repo;
  if (app === "ifttt") return c.event;
  if (app === "webhook") return new URL(c.url).hostname;
  if (app === "notion") { const t = Object.values((body?.properties ?? {}) as Record<string, { title?: { plain_text?: string }[] }>).find((p) => p?.title)?.title?.map((x) => x.plain_text ?? "").join(""); return (t || "a page").slice(0, 60); }
  return `ends ${(c.url ?? c.token ?? "").slice(-4)}`;
}

export async function leave(id: string): Promise<void> {
  const [r] = await rows(id);
  if (!r) return;
  const c = read(r.k);
  if (r.k.app === "telegram" && c) await reach(bot(c.token, "deleteWebhook"), 5000);
  const { error } = await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", TYPE);
  if (error) throw new Error(error.message);
}

/** Sends it, and writes down how that went beside the connection. */
export async function sendTo(id: string, out: Out): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  if (id === EMAIL) {
    const { mailMyself } = await import("@/infrastructure/integrations/google");
    const text = plain(out.text.trim()), [first, ...rest] = text.split("\n");
    const sent = await mailMyself(first.length > 120 ? out.event ?? "From SAGE" : first, (first.length > 120 ? text : rest.join("\n").trim()) || first).catch(() => false);
    return sent ? { ok: true, name: "your email" } : { ok: false, error: sent === null ? "Google isn't signed in any more. Reconnect it in Settings." : "Gmail didn't take it. Reconnecting Google in Settings usually fixes that." };
  }
  const [r] = await rows(id);
  if (!r) return { ok: false, error: "That app is no longer connected." };
  const c = keyStorageAvailable() ? read(r.k) : null;
  if (!c) return { ok: false, error: `${r.k.name}'s key can't be read any more. Disconnect it and connect it again.` };
  if (r.k.app === "telegram" && !c.chat) return { ok: false, error: "Telegram is waiting for you to press Start in the bot's chat." };
  const a = await reach(callFor(r.k.app, c, out)), ok = a.status >= 200 && a.status < 300 && a.body?.ok !== false;
  const error = ok ? undefined : a.refused ?? sayRefusal(r.k.app, a.status, r.k.name);
  const { lastError: _was, ...rest } = r.k; void _was;
  await write(id, ok ? { ...rest, lastOkAt: new Date().toISOString() } : { ...rest, lastError: error });
  return ok ? { ok: true, name: r.k.name } : { ok: false, error: error! };
}

export interface Update { message?: { text?: string; chat?: { id?: number; type?: string } } }
export type Heard = { kind: "no" } | { kind: "quiet" } | { kind: "paired"; say: (t: string) => Promise<void> } | { kind: "said"; text: string; say: (t: string) => Promise<void>; typing: () => Promise<void> };
/**
 * Something arrived for the bot.
 *
 * Anybody can find a bot and write to it, so only one chat is ever listened to:
 * the first to arrive with the code from SAGE's own page.
 */
export async function hear(id: string, secret: string, u: Update): Promise<Heard> {
  if (!keyStorageAvailable() || !timingSafeEqual(secret, sign(`telegram:${id}`))) return { kind: "no" };
  const [r] = await rows(id), c = r?.k.app === "telegram" ? read(r.k) : null, chat = u.message?.chat;
  if (!r || !c || !chat?.id || chat.type !== "private") return { kind: "quiet" };
  const say = async (text: string) => { await reach(bot(c.token, "sendMessage", { chat_id: chat.id, text: plain(text).slice(0, 4000) })); };
  const text = (u.message?.text ?? "").trim();
  if (!c.chat) {
    const code = text.match(/^\/start (\S+)$/)?.[1] ?? "";
    if (!timingSafeEqual(code, sign(`pair:${id}`))) return { kind: "quiet" };
    const { open: _done, ...k } = r.k; void _done;
    const { error } = await write(id, { ...k, sealed: seal(JSON.stringify({ ...c, chat: String(chat.id) })), lastOkAt: new Date().toISOString() });
    return error ? { kind: "quiet" } : { kind: "paired", say };
  }
  if (String(chat.id) !== c.chat) return { kind: "quiet" };
  return { kind: "said", text, say, typing: async () => { await reach(bot(c.token, "sendChatAction", { chat_id: chat.id, action: "typing" })); } };
}
