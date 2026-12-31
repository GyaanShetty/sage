import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { keyStorageAvailable, sign } from "@/core/ops/keys";
import { timingSafeEqual } from "@/lib/security";
import { fromNow, tidyRecipe, tidyTrigger, type Recipe, type Trigger } from "./recipe";
import { COLUMNS, type AutomationRow } from "./run";

/** The end of an automation's own address. The number in it goes up to kill the old one. */
const keyFor = (id: string, n: number) => sign(`hook:${id}:${n}`);
export const hookPath = (id: string, t: Trigger): string | null => (t.type === "hook" && keyStorageAvailable() ? `/api/webhook/in/${id}?k=${keyFor(id, t.n)}` : null);
export const opens = (id: string, t: Trigger, k: string): boolean => t.type === "hook" && keyStorageAvailable() && timingSafeEqual(k, keyFor(id, t.n));

/** Older callers send one instruction and a time. */
function shape(v: unknown): unknown {
  const b = (v ?? {}) as Record<string, unknown>;
  return { name: b.name, trigger: b.trigger ?? { type: "daily", time: b.time ?? "08:00" }, steps: b.steps ?? (typeof b.directive === "string" ? [{ do: "do", text: b.directive }] : []) };
}

export async function readAutomation(id: string): Promise<AutomationRow | null> {
  const { data, error } = await db.from("Automation").select(COLUMNS).eq("id", id).eq("userId", DEFAULT_USER_ID).maybeSingle();
  if (error) throw new Error(error.message);
  return data as AutomationRow | null;
}

export async function addAutomation(v: unknown, enabled = true): Promise<{ ok: true; id: string; recipe: Recipe } | { ok: false; error: string }> {
  const t = tidyRecipe(shape(v));
  if (!t.ok) return t;
  await ensureDefaultUser();
  const id = crypto.randomUUID(), { name, trigger, steps } = t.recipe;
  const { error } = await db.from("Automation").insert({ id, userId: DEFAULT_USER_ID, name, trigger: fromNow(trigger), workflow: { steps }, enabled });
  return error ? { ok: false, error: error.message } : { ok: true, id, recipe: t.recipe };
}

/** Changes what was sent and leaves the rest. */
export async function editAutomation(id: string, v: unknown): Promise<{ ok: boolean; error?: string }> {
  const was = await readAutomation(id), b = (v ?? {}) as Record<string, unknown>;
  if (!was) return { ok: false, error: "That automation is no longer here." };
  const patch: Record<string, unknown> = {};
  if (typeof b.enabled === "boolean") { patch.enabled = b.enabled; if (b.enabled && !was.enabled) patch.trigger = fromNow(was.trigger); }
  if (b.renew === true && was.trigger.type === "hook") patch.trigger = { ...was.trigger, n: was.trigger.n + 1 };
  if (b.trigger !== undefined || b.steps !== undefined || b.name !== undefined || b.directive !== undefined) {
    const { stepsOf } = await import("./recipe");
    const t = tidyRecipe({ name: b.name ?? was.name, trigger: b.trigger ?? was.trigger, steps: b.steps ?? (typeof b.directive === "string" ? [{ do: "do", text: b.directive }] : stepsOf(was.workflow)) });
    if (!t.ok) return t;
    patch.name = t.recipe.name; patch.workflow = { steps: t.recipe.steps };
    const next = t.recipe.trigger, old = tidyTrigger(was.trigger);
    const bare = (x: Trigger | null) => JSON.stringify({ ...x, since: undefined });
    // The same address goes on working through an edit.
    if (bare(next) !== bare(old)) patch.trigger = next.type === "hook" && was.trigger.type === "hook" ? was.trigger : fromNow(next);
  }
  if (!Object.keys(patch).length) return { ok: false, error: "Nothing to change." };
  const { error } = await db.from("Automation").update(patch).eq("id", id).eq("userId", DEFAULT_USER_ID);
  return error ? { ok: false, error: error.message } : { ok: true };
}
