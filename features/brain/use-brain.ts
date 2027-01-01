"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Entry } from "@/core/brain";
import { useFeed } from "@/lib/feed";

export async function tell<T = unknown>(body: object): Promise<{ ok: boolean; data?: T; error?: string }> {
  return fetch("/api/brain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false, error: "Nothing answered. Check the connection and try again." }));
}

/** Everything in the brain, with changes made here shown at once. */
export function useBrain(initial: Entry[] | null) {
  const feed = useFeed<Entry[]>("/api/brain", { everyMs: 5 * 60_000, scopes: ["notes", "boards"] });
  const [mine, setMine] = useState<Map<string, Entry | null>>(new Map());
  // What was kept from last time is older than what the page came with.
  const base = feed.old ? initial ?? feed.data : feed.data ?? initial;
  // What has come back from the server at least as new takes over again.
  useEffect(() => { if (feed.data && !feed.old) setMine((m) => { const at = new Map(feed.data!.map((e) => [e.id, e.at])), left = [...m].filter(([id, e]) => (e ? (at.get(id) ?? "") < e.at : at.has(id))); return left.length === m.size ? m : new Map(left); }); }, [feed.data, feed.old]);
  const all = useMemo(() => {
    if (!base) return null;
    const had = new Set(base.map((e) => e.id));
    return [...[...mine].filter(([id, e]) => e && !had.has(id)).map(([, e]) => e!), ...base.flatMap((e) => { const m = mine.get(e.id); return m === null ? [] : [m ?? e]; })].sort((a, b) => b.at.localeCompare(a.at));
  }, [base, mine]);
  const put = useCallback((id: string, e: Entry | null) => setMine((m) => new Map(m).set(id, e)), []);
  return { all, put, failed: feed.failed && !base };
}
