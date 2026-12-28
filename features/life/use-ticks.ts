"use client";

import { useState } from "react";
import type { Next } from "@/core/life";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

/**
 * Ticking things off where they stand.
 *
 * A tick shows at once and is taken back if it wasn't saved. What was ticked
 * stays in the list, struck through, so a slip can be undone after the page
 * has read itself again and no longer lists it.
 */
export function useTicks() {
  const [done, setDone] = useState<Record<string, { item: Next; area: number }>>({});
  const [error, setError] = useState<string | null>(null);

  const put = (item: Next, area: number, on: boolean) => setDone((was) => {
    const next = { ...was };
    if (on) next[item.id] = { item, area }; else delete next[item.id];
    return next;
  });

  async function tick(item: Next, area: number, on: boolean) {
    if (!item.act) return;
    put(item, area, on); setError(null); if (on) sound.tick();
    const { url, method, scope } = item.act;
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(on ? item.act.on : item.act.off) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) notifyDataChanged(scope);
    else { put(item, area, !on); setError(`"${item.text}" wasn't saved. Try again.`); }
  }

  const merge = (list: Next[], area: number) => {
    const ids = new Set(list.map((x) => x.id));
    return [...list, ...Object.values(done).filter((d) => d.area === area && !ids.has(d.item.id)).map((d) => d.item)];
  };
  return { done, tick, merge, error };
}
