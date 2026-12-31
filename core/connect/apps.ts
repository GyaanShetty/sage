/**
 * The apps SAGE can send to, and what each one needs.
 *
 * Every one of these works from an address or a key the user copies out of the
 * app, so none of them needs a developer account or a redeploy. Safe to load in
 * the browser: there is nothing here but words and the shape of a key.
 */
export interface Field { key: string; label: string; hint: string; secret?: boolean; ok: RegExp; wrong: string }
export interface App {
  id: AppId; name: string; does: string;
  /** How to get what the fields ask for, one thing at a time. */
  how: string[]; link?: { href: string; text: string }; fields: Field[];
  /** What a person should know before they start. */
  note?: string;
}
export const APP_IDS = ["telegram", "discord", "slack", "notion", "todoist", "github", "zapier", "make", "ifttt", "webhook"] as const;
export type AppId = (typeof APP_IDS)[number];
export const isApp = (v: unknown): v is AppId => APP_IDS.includes(v as AppId);

const url = (label: string, hint: string, ok: RegExp, wrong: string): Field => ({ key: "url", label, hint, secret: true, ok, wrong });

export const APPS: App[] = [
  { id: "telegram", name: "Telegram", does: "Sends you messages, and answers when you write back.",
    how: ["Open BotFather in Telegram and send it /newbot.", "Give the bot any name. BotFather answers with a token.", "Paste the token here, then press Start in the chat that opens."],
    link: { href: "https://t.me/BotFather", text: "Open BotFather" },
    fields: [{ key: "token", label: "Bot token", hint: "123456789:AAE…", secret: true, ok: /^\d{6,12}:[\w-]{30,50}$/, wrong: "A bot token is numbers, a colon, then a long string." }] },
  { id: "discord", name: "Discord", does: "Posts in a channel.",
    how: ["In your server, open the channel's settings, then Integrations, then Webhooks.", "Make a new webhook and copy its address."],
    fields: [url("Webhook address", "https://discord.com/api/webhooks/…", /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/, "That should start with https://discord.com/api/webhooks/")] },
  { id: "slack", name: "Slack", does: "Posts in a channel.",
    how: ["Create an app at Slack, from scratch, in your workspace.", "Switch on Incoming Webhooks and add one to a channel.", "Copy the webhook address."], link: { href: "https://api.slack.com/apps", text: "Open Slack apps" },
    fields: [url("Webhook address", "https://hooks.slack.com/services/…", /^https:\/\/hooks\.slack\.com\/services\/[\w/]+$/, "That should start with https://hooks.slack.com/services/")] },
  { id: "notion", name: "Notion", does: "Adds a page under one you choose.",
    how: ["Make an internal integration in Notion and copy its secret.", "Open the page it should write under. In the ••• menu, add your integration as a connection.", "Copy that page's link."], link: { href: "https://www.notion.so/profile/integrations", text: "Open Notion integrations" },
    fields: [{ key: "token", label: "Integration secret", hint: "ntn_…", secret: true, ok: /^(?:ntn|secret)_\w{20,}$/, wrong: "A Notion secret starts with ntn_ or secret_." },
      { key: "page", label: "Page link", hint: "https://www.notion.so/…", ok: /[0-9a-f]{32}(?:\?|#|$)|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i, wrong: "Copy the link from the page's Share menu." }] },
  { id: "todoist", name: "Todoist", does: "Adds a task to your inbox.",
    how: ["In Todoist, open Settings, then Integrations, then Developer.", "Copy the API token."], link: { href: "https://app.todoist.com/app/settings/integrations/developer", text: "Open Todoist settings" },
    fields: [{ key: "token", label: "API token", hint: "40 letters and numbers", secret: true, ok: /^[0-9a-f]{40}$/i, wrong: "A Todoist token is 40 letters and numbers." }] },
  { id: "github", name: "GitHub issues", does: "Opens an issue in a repository.",
    how: ["Make a fine-grained token for one repository, with Issues set to read and write.", "Paste it, and say which repository."], link: { href: "https://github.com/settings/personal-access-tokens/new", text: "Make a token" },
    fields: [{ key: "token", label: "Token", hint: "github_pat_…", secret: true, ok: /^(?:github_pat_|ghp_)\w{20,}$/, wrong: "A GitHub token starts with github_pat_ or ghp_." },
      { key: "repo", label: "Repository", hint: "owner/name", ok: /^[\w.-]+\/[\w.-]+$/, wrong: "Write it as owner/name." }] },
  { id: "zapier", name: "Zapier", does: "Starts a Zap, which can reach thousands of apps.", note: "Zapier charges for its webhook step. Make has a free plan that includes it.",
    how: ["Make a Zap that starts with Webhooks by Zapier, Catch Hook.", "Copy the address it gives you."], link: { href: "https://zapier.com/app/zaps", text: "Open Zapier" },
    fields: [url("Hook address", "https://hooks.zapier.com/hooks/catch/…", /^https:\/\/hooks\.zapier\.com\/hooks\/catch\/[\w/]+$/, "That should start with https://hooks.zapier.com/hooks/catch/")] },
  { id: "make", name: "Make", does: "Starts a scenario: Google Sheets, WhatsApp Business, Trello and the rest.",
    how: ["Make a scenario that starts with Webhooks, Custom webhook.", "Copy the address it gives you."], link: { href: "https://www.make.com", text: "Open Make" },
    fields: [url("Hook address", "https://hook.eu2.make.com/…", /^https:\/\/hook\.(?:[\w-]+\.)?(?:make|integromat)\.com\/\w+$/, "That should look like https://hook.eu2.make.com/…")] },
  { id: "ifttt", name: "IFTTT", does: "Fires an applet: lights, plugs, phone actions.", note: "IFTTT only offers its Webhooks service on a paid plan.",
    how: ["Make an applet that starts with Webhooks, and name its event.", "Copy your key from the Webhooks service page."], link: { href: "https://ifttt.com/maker_webhooks", text: "Open IFTTT Webhooks" },
    fields: [{ key: "key", label: "Key", hint: "From the Webhooks documentation page", secret: true, ok: /^[\w-]{16,60}$/, wrong: "That doesn't look like an IFTTT key." }, { key: "event", label: "Event name", hint: "sage_says", ok: /^\w{1,60}$/, wrong: "Letters, numbers and underscores only." }] },
  { id: "webhook", name: "Any address", does: "Sends to n8n, Home Assistant or something you built.",
    how: ["Paste the https address that should be told. It is sent JSON with text, event, at and data."],
    fields: [url("Address", "https://…", /^https:\/\/[^\s/@]+\.[^\s/@]+(?:\/\S*)?$/, "It has to be a full https address.")] },
];
export const appOf = (id: AppId) => APPS.find((a) => a.id === id)!;

/** What was pasted, if every part of it could be right, or what is wrong with it. */
export function readFields(id: AppId, given: Record<string, unknown>): { ok: true; creds: Record<string, string> } | { ok: false; error: string } {
  const creds: Record<string, string> = {};
  for (const f of appOf(id).fields) {
    const v = String(given[f.key] ?? "").trim();
    if (!v || v.length > 600) return { ok: false, error: `${f.label} is missing.` };
    if (!f.ok.test(v)) return { ok: false, error: f.wrong };
    creds[f.key] = v;
  }
  return { ok: true, creds };
}

/** Email to yourself, which needs nothing new when Google is already signed in. */
export const EMAIL = "email";
/** One connection, with nothing secret in it. */
export interface Link { id: string; app: AppId | "email"; name: string; /** What tells two of the same app apart. */ hint: string; ready: boolean; /** Where to finish, when it isn't. */ open?: string; readable: boolean; lastOkAt?: string; lastError?: string }
