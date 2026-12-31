import type { UIMessage } from "ai";

/** What is worked out about a turn, on either side of the wire. */

type Part = UIMessage["parts"][number];
type ToolPart = { type: string; state?: string; toolCallId?: string; input?: unknown; output?: unknown; errorText?: string; approval?: { id: string; approved?: boolean } };
export const isTool = (p: Part): boolean => p.type.startsWith("tool-");
export const asTool = (p: Part): ToolPart => p as unknown as ToolPart;

/**
 * These wait for a yes. Each reaches something outside SAGE, or can't be taken
 * back, and the text of a page or a mail is in front of the model when it asks.
 */
export const ASK_FIRST = ["create_calendar_event", "move_calendar_event", "cancel_calendar_event", "create_github_repo", "phone_action"] as const;

/** The answer, and what could be asked next. A half-written last line stays out of sight. */
export function splitNext(text: string): { body: string; next: string[] } {
  const m = /(?:^|\n)[ \t]*\**Next:\**[ \t]*([^\n]*)\s*$/i.exec(text);
  if (m) return { body: text.slice(0, m.index).trimEnd(), next: m[1].split("|").map((s) => s.trim().replace(/^[-*"“]+|["”]+$/g, "").trim()).filter((s) => s.length > 2 && s.length <= 90).slice(0, 3) };
  return { body: text.replace(/\n[ \t]*\**N(?:e(?:x(?:t(?::\**)?)?)?)?$/i, ""), next: [] };
}

export const textOf = (m: Pick<UIMessage, "parts"> | undefined): string => m?.parts.filter((p): p is Extract<Part, { type: "text" }> => p.type === "text").map((p) => p.text).join("\n") ?? "";

const DATA = /^data:/;
const said = (name?: string) => `[a picture was here${name ? `: ${name}` : ""}]`;

/** Pictures are sent once and not kept: a photograph in a row is a megabyte in every later read. */
export const lighten = (parts: UIMessage["parts"]): UIMessage["parts"] =>
  parts.map((p) => (p.type === "file" && DATA.test(p.url) ? { type: "text", text: said(p.filename) } : p));

/** What goes over the wire: the last of the talk, with only the newest pictures in it. */
export function trim(messages: UIMessage[], keep = 30): UIMessage[] {
  const late = messages.slice(-keep), last = late.findLastIndex((m) => m.role === "user");
  return late.map((m, i) => (i === last ? m : { ...m, parts: lighten(m.parts) }));
}

/** A question left unanswered, or a job cut off, can't be sent back as if it had finished. */
export function settle(messages: UIMessage[]): UIMessage[] {
  const open = (p: Part) => isTool(p) && ["input-streaming", "input-available", "approval-requested", "approval-responded"].includes(asTool(p).state ?? "");
  return messages.map((m, i) => (i < messages.length - 1 && m.parts.some(open) ? { ...m, parts: m.parts.filter((p) => !open(p)) } : m)).filter((m) => m.parts.length);
}

/** How to take back what a tool just made. Only the kinds with one row and a way to delete it. */
export function undoOf(tool: string, output: unknown): { url: string; scope: string } | null {
  const o = (output ?? {}) as { ok?: boolean; id?: unknown };
  if (o.ok !== true || typeof o.id !== "string") return null;
  const id = encodeURIComponent(o.id);
  switch (tool) {
    case "create_task": return { url: `/api/task/${id}`, scope: "tasks" };
    case "create_note": return { url: `/api/note/${id}`, scope: "notes" };
    case "log_expense": return { url: `/api/expenses?id=${id}`, scope: "expenses" };
    case "log_income": return { url: `/api/money?id=${id}`, scope: "money" };
    case "log_workout": return { url: `/api/health?id=${id}`, scope: "health" };
    case "log_water": return { url: `/api/health?report=${id}`, scope: "health" };
    case "make_routine": return { url: `/api/fitness/routines?id=${id}`, scope: "routines" };
    case "log_food": return { url: `/api/fitness?food=${id}`, scope: "health" };
    case "make_automation": return { url: `/api/automation/${id}`, scope: "automations" };
    case "draw_board": return { url: `/api/board?id=${id}`, scope: "boards" };
    default: return null;
  }
}

/** Which lists are out of date once a tool has run. */
export const SCOPE: Record<string, string> = {
  create_task: "tasks", complete_task: "tasks", create_note: "notes", log_expense: "expenses", log_income: "money", set_balance: "money", log_workout: "health", log_food: "health", log_water: "health", make_routine: "routines", habits: "habits", keeping_up: "people",
  create_reminder: "reminders", snooze_reminder: "reminders", create_calendar_event: "calendar", move_calendar_event: "calendar", cancel_calendar_event: "calendar",
  add_asset: "assets", product_update: "products", watch_company: "stocks", log_study: "study", log_subject_session: "study", mark_unit: "study", draw_board: "boards", make_automation: "automations", career_update: "career",
};

/** Ways in, by page. The first is always the page itself. */
const READ = "Read this page to me in three lines";
const WAYS: [RegExp, string[]][] = [
  [/^\/(dashboard)?$/, ["What should I do first today?", "Show my sleep against my steps", "Where did my money go this month?"]],
  [/^\/(automations)/, ["What is running by itself, and did any fail?", "Every weekday at 8, send me my day", "Tell me when I spend over 2000", "Which apps are connected?"]],
  [/^\/(fitness)/, ["What should I train today?", "Make me a push day routine", "Did I eat enough protein today?", "Show my protein by day"]],
  [/^\/(health)/, [READ, "Show my sleep against my steps", "Am I getting stronger?", "Show my steps by day of the week"]],
  [/^\/budget/, ["How long will my money last?", "Show my balance over 90 days", "Where did my money go this month?", "Show money in against spending"]],
  [/^\/(portfolio|assets|markets)/, [READ, "Where did my money go this month?", "Show my spending by day of the week", "What falls due next?"]],
  [/^\/(crowler|learn)/, [READ, "What moved on the NSE today, and why?", "How has INFY done over five years?", "Teach me one thing from this page"]],
  [/^\/(news|morning)/, [READ, "What here matters to me?", "What happened in the markets today?"]],
  [/^\/(workspace|sitrep|console)/, [READ, "What is late, and what goes first?", "Show my finished tasks by week"]],
  [/^\/(study|exam|education|review|explain|knowledge|read)/, [READ, "What should I study tonight?", "Show my study time by week", "Quiz me on this page"]],
  [/^\/(habits)/, [READ, "Which streak is about to break?", "Show my habits by day of the week"]],
  [/^\/(people|house)/, [READ, "Who have I not spoken to in a while?", "What is due at home?"]],
  [/^\/(board)/, ["Draw how a page loads, from link to screen", "Draw my week as columns", "Draw the pros and cons of moving out"]],
  [/^\/(code|push|products)/, [READ, "What did I ship this month?", "Show my code pushes by week"]],
  [/^\/(mail|calendar|career)/, [READ, "What needs an answer from me?", "What is coming up this week?"]],
];
export const waysIn = (path: string): string[] => WAYS.find(([re]) => re.test(path))?.[1] ?? [READ, "What should I do first today?", "What changed since yesterday?"];
