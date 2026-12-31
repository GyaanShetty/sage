import { generateObject } from "ai";
import { z } from "zod";
import type { Link } from "@/core/connect/apps";
import { getModel } from "@/infrastructure/llm";
import { toUtc } from "@/lib/clock";
import { TZ } from "@/lib/config";
import { DAILY_WHEN, DOES, EVENTS, tidyRecipe, TRIGGERS, type Recipe } from "./recipe";

/** The one shape a model is asked for, here and in the chat. Times are the user's own, never UTC. */
export const draftSchema = z.object({
  name: z.string().max(80).describe("2 to 5 plain words"),
  when: z.enum(["daily", ...DAILY_WHEN, ...EVENTS, "hook"]).describe(`What sets it off. ${Object.entries(TRIGGERS).map(([k, t]) => `${k}: ${t.ask}`).join("; ")}`),
  time: z.string().optional().describe("Only for daily: HH:MM, 24 hour, in the user's own time"),
  days: z.array(z.number().int().min(0).max(6)).optional().describe("Only for daily, and only if not every day. 0 is Sunday"),
  amount: z.number().optional().describe("The least it takes: rupees for spent and income, AQI, percent, or steps"),
  about: z.string().max(60).optional().describe("Only for task_done, spent, income, habit, reminder: a word that has to be in it, like a shop or a habit's name"),
  steps: z.array(z.object({
    do: z.enum(DOES).describe("do: SAGE works on it with its tools (reads tasks, mail, calendar, spending, the web) and its report becomes {answer}. write: SAGE only writes some words, which become {answer}. send: to a connected app. tell: a notification. task: add a task. note: save a note, first line is the title"),
    text: z.string().max(2000).describe("The instruction for do and write, or the words to send. Curly names are filled in: {what} is what happened in a sentence, {answer} is what SAGE wrote, {date}, {time}, and what that trigger gives"),
    app: z.string().optional().describe("Only for send: the id of a connected app, exactly as listed"),
  })).min(1).max(6),
});
export type Draft = z.infer<typeof draftSchema>;

/** A draft as a recipe. An app that isn't there is left for the user to choose, not guessed at. */
export function fromDraft(d: Draft, links: Pick<Link, "id" | "app" | "name">[]): { ok: true; recipe: Recipe; missing: boolean } | { ok: false; error: string } {
  const time = /^([01]?\d|2[0-3]):[0-5]\d$/.test(d.time ?? "") ? d.time!.padStart(5, "0") : "08:00";
  const trigger = d.when === "daily" ? { type: "daily", time: toUtc(time, TZ), days: d.days }
    : d.when === "hook" ? { type: "hook", n: 1 }
    : (EVENTS as readonly string[]).includes(d.when) ? { type: "event", on: d.when, over: d.amount, match: d.about }
    : { type: "condition", when: d.when, threshold: d.amount };
  let missing = false;
  const steps = d.steps.map((s) => {
    if (s.do !== "send") return { do: s.do === "do" && d.when === "hook" ? "write" : s.do, text: s.text };
    const want = (s.app ?? "").toLowerCase(), hit = links.find((l) => l.id === s.app) ?? links.find((l) => want && (l.app === want || l.name.toLowerCase() === want));
    if (!hit) missing = true;
    return { do: "send", text: s.text, to: hit?.id ?? "?" };
  });
  const t = tidyRecipe({ name: d.name, trigger, steps });
  return t.ok ? { ok: true, recipe: { ...t.recipe, steps: t.recipe.steps.map((s) => (s.to === "?" ? { do: s.do, text: s.text } : s)) }, missing } : t;
}

export async function draftFrom(said: string, links: Link[]): Promise<ReturnType<typeof fromDraft>> {
  const model = getModel("smart") ?? getModel("fast");
  if (!model) return { ok: false, error: "There is no AI key yet. Add one in Settings, or build it by hand." };
  try {
    const { object } = await generateObject({
      model, schema: draftSchema,
      system: `You turn one sentence from the user into one automation. Use the fewest steps that do it. If something should be sent and SAGE has to work it out first, that is a do or write step and then a send of {answer}. If they name an app that isn't connected, still use a send step and put the app's plain name in app.\nEach trigger also gives: ${Object.entries(TRIGGERS).filter(([, t]) => t.gives.length).map(([k, t]) => `${k}: ${t.gives.map((g) => `{${g}}`).join(" ")}`).join("; ")}.\nConnected apps: ${links.filter((l) => l.ready).map((l) => `${l.id} is ${l.name} (${l.hint})`).join("; ") || "none"}.`,
      prompt: said.slice(0, 600),
    });
    return fromDraft(object, links);
  } catch { return { ok: false, error: "SAGE couldn't work that one out just now. Try saying it another way, or build it by hand." }; }
}
