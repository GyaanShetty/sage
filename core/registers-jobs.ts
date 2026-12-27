import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { sendPush } from "@/infrastructure/push";
import { sayDays, type Due } from "@/core/assets";

/** Days before a date at which it is worth a notification. */
export const AHEAD = [30, 7, 1, 0] as const;

/** Which of the four it is today, if it is one. An EMI only on the last two. */
export const reminds = (d: Pick<Due, "what" | "days">): boolean =>
  (AHEAD as readonly number[]).includes(d.days) && !((d.what === "EMI" || d.what === "charges") && d.days > 1);

/** A claim on saying something once. False when it has been said already. */
async function claim(key: string): Promise<boolean> {
  await ensureDefaultUser();
  // The id is the key, so two beats racing each other can't both win.
  const { error } = await db.from("Event").insert({ id: `notify.sent.${key}`, userId: DEFAULT_USER_ID, type: "notify.sent", payload: { key } });
  return !error;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Yesterday's worth on the record, and anything about to fall due. */
export async function runVault(): Promise<Record<string, unknown>> {
  const { readRegister, snapshot } = await import("@/core/assets/store");
  const r = await readRegister();
  await snapshot(r);
  const say: Due[] = [];
  for (const d of r.due.filter(reminds)) if (await claim(`asset:${d.item}:${d.what}:${d.on}:${d.days}`)) say.push(d);
  if (say.length) {
    const line = (d: Due) => `${d.name} ${d.what} ${sayDays(d.days)}${d.amount ? `, ${rupees(d.amount)}` : ""}`;
    await sendPush({ title: say.length === 1 ? say[0].name : `${say.length} dates coming up`, body: say.map(line).join("\n"), tag: "vault", url: "/assets" });
  }
  return { items: r.items.length, said: say.length };
}

/** Look at every live product. Speaks when one goes down, and when it is back. */
export async function runUptime(): Promise<Record<string, unknown>> {
  const { look } = await import("@/core/products/store");
  const seen = await look();
  if (!seen.length) return { skipped: "no live product has an address" };
  for (const s of seen) {
    const was = s.was?.up ?? true;
    if (was === s.now.up) continue;
    await sendPush({
      title: s.now.up ? `${s.product.name} is back` : `${s.product.name} is down`,
      body: s.now.up ? `Answered in ${s.now.ms} ms.` : s.now.status ? `It answered with an error, ${s.now.status}.` : "It didn't answer, twice in a row.",
      tag: `up-${s.product.id}`, url: "/products",
    });
  }
  return { looked: seen.length, down: seen.filter((s) => !s.now.up).length };
}
