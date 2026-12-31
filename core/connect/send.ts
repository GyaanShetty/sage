import type { AppId } from "./apps";

/** One message out. `data` goes along only to the apps that take more than words. */
export interface Out { text: string; event?: string; data?: Record<string, string>; at?: string }
export interface Call { url: string; method: "GET" | "POST"; headers: Record<string, string>; body?: string }

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** Without the marks a model puts round things, for the places that would show them as they are. */
export const plain = (s: string) => s.replace(/^#{1,6}\s+/gm, "").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/^(\s*)[*-]\s+/gm, "$1• ").replace(/`([^`\n]+)`/g, "$1");
const json = (url: string, body: unknown, headers: Record<string, string> = {}): Call => ({ url, method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const look = (url: string, headers: Record<string, string> = {}): Call => ({ url, method: "GET", headers });
const titled = (text: string, n: number) => { const [first, ...rest] = text.trim().split("\n"); return { title: cut(first || "From SAGE", n), rest: first.length > n ? text.trim() : rest.join("\n").trim() }; };

export const pageId = (link: string) => (link.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i) ?? link.match(/[0-9a-f]{32}(?=\?|#|$)/i))?.[0].replace(/-/g, "") ?? "";
const notion = (c: Record<string, string>) => ({ authorization: `Bearer ${c.token}`, "notion-version": "2025-09-03" });
const github = (c: Record<string, string>) => ({ authorization: `Bearer ${c.token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "sage" });
export const bot = (token: string, method: string, body: unknown = {}) => json(`https://api.telegram.org/bot${token}/${method}`, body);

/** The request that delivers a message. Nothing is sent here, so all of it can be tested. */
export function callFor(app: AppId, c: Record<string, string>, o: Out): Call {
  const text = o.text.trim() || "(empty)";
  switch (app) {
    case "telegram": return bot(c.token, "sendMessage", { chat_id: c.chat, text: cut(plain(text), 4000), link_preview_options: { is_disabled: true } });
    // A name in someone else's text must not ring everybody in the channel.
    case "discord": return json(c.url, { content: cut(text, 1990), allowed_mentions: { parse: [] } });
    case "slack": return json(c.url, { text: cut(plain(text), 3500).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") });
    case "notion": {
      const { title, rest } = titled(text, 120);
      const lines = rest.split(/\n+/).filter(Boolean).slice(0, 90);
      return json("https://api.notion.com/v1/pages", {
        parent: { page_id: pageId(c.page) }, properties: { title: { title: [{ text: { content: title } }] } },
        children: lines.map((l) => ({ object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: cut(l, 1900) } }] } })),
      }, notion(c));
    }
    case "todoist": { const { title, rest } = titled(text, 480); return json("https://api.todoist.com/api/v1/tasks", { content: title, ...(rest ? { description: cut(rest, 8000) } : {}) }, { authorization: `Bearer ${c.token}` }); }
    case "github": { const { title, rest } = titled(text, 200); return json(`https://api.github.com/repos/${c.repo}/issues`, { title, ...(rest ? { body: cut(rest, 20_000) } : {}) }, github(c)); }
    case "ifttt": return json(`https://maker.ifttt.com/trigger/${encodeURIComponent(c.event)}/with/key/${encodeURIComponent(c.key)}`, { value1: cut(plain(text), 3000), value2: o.event ?? "", value3: o.at ?? "" });
    case "zapier": case "make": case "webhook": return json(c.url, { text: cut(text, 8000), event: o.event ?? "message", at: o.at ?? new Date().toISOString(), data: o.data ?? {} });
  }
}

/** Proves a key works, quietly where the app has a way to ask and with a hello where it doesn't. */
export function checkFor(app: AppId, c: Record<string, string>): Call {
  switch (app) {
    case "telegram": return bot(c.token, "getMe");
    case "discord": return look(c.url);
    case "notion": return look(`https://api.notion.com/v1/pages/${pageId(c.page)}`, notion(c));
    case "todoist": return look("https://api.todoist.com/api/v1/projects?limit=1", { authorization: `Bearer ${c.token}` });
    case "github": return look(`https://api.github.com/repos/${c.repo}`, github(c));
    default: return callFor(app, c, { text: "SAGE is connected.", event: "hello" });
  }
}

/** Why it was refused, in words that say what to do about it. */
export function sayRefusal(app: AppId, status: number, name: string): string {
  if (status === 0) return `${name} could not be reached.`;
  if (status === 401 || (status === 403 && app !== "github")) return `${name} didn't accept that key. It may have been replaced.`;
  if (status === 404 && app === "notion") return "Notion can't see that page. Add your integration to it as a connection.";
  if ((status === 403 || status === 404) && app === "github") return "GitHub can't open that repository with this token.";
  if (status === 404 || status === 410) return `${name} says that address no longer exists.`;
  if (status === 429) return `${name} is asking for a pause. Try again in a minute.`;
  if (status >= 300 && status < 400) return `${name} sent it somewhere else, so nothing was delivered.`;
  return status >= 500 ? `${name} is having trouble. Try again shortly.` : `${name} refused it (${status}).`;
}
