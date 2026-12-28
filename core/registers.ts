import { within } from "@/lib/budget";
import { sayDays, worthSaying, type Due } from "@/core/assets";
import type { Flag } from "@/core/products";

/**
 * The school, the vault and the product desk, in the few figures the dashboard
 * and the Core want from them. One request rather than three, each part on its
 * own clock: a slow gold price must not cost the count of lessons due.
 */

export interface Registers {
  school: { learned: number; total: number; due: number; days: number; next: { id: string; title: string } | null; account: { gain: number; gainPct: number; trades: number } | null } | null;
  vault: { net: number; own: number; owed: number; monthly: number; count: number; missing?: number; dates: (Due & { say: string })[]; past: { day: string; net: number }[] } | null;
  products: { id: string; name: string; sort: string; stage: string; up: boolean | null; open: number; now: string | null; stock: number | null; sold30: number; flags: Flag[] }[] | null;
}

export async function readRegisters(): Promise<Registers> {
  const [school, vault, products] = await Promise.all([
    within((async (): Promise<Registers["school"]> => {
      const [{ readAccount, readProgress }, { lessonAt }] = await Promise.all([import("@/core/school/store"), import("@/core/school/course")]);
      const [p, a] = await Promise.all([readProgress(), readAccount().catch(() => null)]);
      const next = p.next ? lessonAt(p.next) : undefined;
      return {
        learned: p.learned, total: p.total, due: p.due.length, days: p.days, next: next ? { id: next.id, title: next.title } : null,
        account: a?.trades ? { gain: a.gain, gainPct: a.gainPct, trades: a.trades } : null,
      };
    })(), 6000, null),
    within((async (): Promise<Registers["vault"]> => {
      const { history, readRegister } = await import("@/core/assets/store");
      const [r, past] = await Promise.all([readRegister(), history()]);
      return {
        net: r.net, own: r.own, owed: r.owed, monthly: r.monthly, count: r.items.length + (r.shares.count ? 1 : 0), missing: r.shares.missing,
        dates: r.due.slice(0, 12).map((d) => ({ ...d, say: sayDays(d.days) })), past: past.slice(-60),
      };
    })(), 8000, null),
    within((async (): Promise<Registers["products"]> => {
      const { readCards } = await import("@/core/products/store");
      return (await readCards(false)).filter((p) => p.stage !== "retired").map((p) => {
        const open = p.work.filter((w) => w.lane !== "done");
        return { id: p.id, name: p.name, sort: p.sort, stage: p.stage, up: p.uptime?.up ?? null, open: open.length, now: open.find((w) => w.lane === "now")?.title ?? null, stock: p.trading.stock, sold30: p.trading.sold30, flags: p.flags };
      });
    })(), 6000, null),
  ]);
  return { school, vault, products };
}

/** The dates worth a line of their own on a page that isn't the vault. */
export const pressing = <T extends Due>(dates: T[]): T[] => dates.filter(worthSaying);
