"use client";

import "@/components/page.css";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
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
    <aside className="flex w-60 shrink-0 flex-col border-r border-[var(--rule-strong)]">
      <div className="p-3">
        <button onClick={newChat} disabled={creating} className="act go w-full">
          {creating ? <i className="spin-b" /> : <Plus aria-hidden />} New chat
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-3">
        {threads.map((thread, i) => (
          <motion.div
            key={thread.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.02 }}
          >
            <Link
              href={`/chat?t=${thread.id}`}
              className={cn(
                "block truncate border-l-2 px-3 py-1.5 text-[13px] transition-colors",
                thread.id === activeId
                  ? "border-[var(--signal)] bg-[var(--signal-faint)] text-foreground"
                  : "border-transparent text-muted hover:border-[var(--rule-strong)] hover:text-foreground",
              )}
            >
              {thread.title ?? "Untitled"}
            </Link>
          </motion.div>
        ))}
      </nav>
    </aside>
  );
}
