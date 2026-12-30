"use client";

import "@/components/page.css";
import "../chat.css";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { ThreadRow } from "@/infrastructure/db/threads";
import { tzDay } from "@/lib/config";

const utc = (s: string) => new Date(/(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`);
/** Newest first already, so each one only has to say which side of a line it falls. */
function group(threads: ThreadRow[]) {
  const today = tzDay(new Date()), week = Date.now() - 7 * 86_400_000, out: { name: string; list: ThreadRow[] }[] = [];
  for (const t of threads) {
    const at = utc(t.updatedAt ?? ""), name = tzDay(at) === today ? "Today" : at.getTime() > week ? "This week" : "Before";
    const last = out.at(-1);
    if (last?.name === name) last.list.push(t); else out.push({ name, list: [t] });
  }
  return out;
}

export function ThreadList({ threads, activeId }: { threads: ThreadRow[]; activeId: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [find, setFind] = useState("");
  const newChat = async () => {
    setBusy(true);
    const id = (await fetch("/api/thread", { method: "POST" }).then((r) => r.json()).catch(() => null))?.data?.id;
    if (id) router.push(`/chat?t=${id}`);
    setBusy(false);
  };
  const want = find.trim().toLowerCase(), shown = want ? threads.filter((t) => (t.title ?? "").toLowerCase().includes(want)) : threads;
  return (
    <aside className="rt-side">
      <button onClick={() => void newChat()} disabled={busy} className="act go">{busy ? <i className="spin-b" /> : <Plus aria-hidden />} New chat</button>
      {threads.length > 8 && <input className="fld" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a chat" aria-label="Find a chat" />}
      <nav aria-label="Past chats">
        {group(shown).map((g) => (
          <section key={g.name}><h2>{g.name}</h2>{g.list.map((t) => <Link key={t.id} href={`/chat?t=${t.id}`} aria-current={t.id === activeId ? "page" : undefined} title={t.title ?? undefined}>{t.title ?? "Untitled"}</Link>)}</section>
        ))}
        {want && !shown.length && <p className="k-note">No chat by that name.</p>}
      </nav>
    </aside>
  );
}
