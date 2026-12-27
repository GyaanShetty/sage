"use client";

import "@/components/page.css";
import "../chat.css";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { ThreadRow } from "@/infrastructure/db/threads";

export function ThreadList({ threads, activeId }: { threads: ThreadRow[]; activeId: string }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const newChat = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/thread", { method: "POST" });
      const { data } = await res.json();
      router.push(`/chat?t=${data.id}`);
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  return (
    <aside className="rt-side">
      <button onClick={newChat} disabled={creating} className="act go">
        {creating ? <i className="spin-b" /> : <Plus aria-hidden />} New chat
      </button>
      <nav aria-label="Past chats">
        {threads.map((t) => (
          <Link key={t.id} href={`/chat?t=${t.id}`} aria-current={t.id === activeId ? "page" : undefined} title={t.title ?? undefined}>
            {t.title ?? "Untitled"}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
