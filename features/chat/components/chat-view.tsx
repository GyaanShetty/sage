"use client";

import "../chat.css";
import { useEffect, useRef } from "react";
import type { UIMessage } from "ai";
import { useRouter } from "next/navigation";
import { Scenery } from "@/components/kit";
import { Talk } from "@/features/ask/talk";
import { useTalk } from "@/features/ask/use-ask";

const WAYS: { name: string; asks: string[] }[] = [
  { name: "Look something up", asks: ["What is late, and what goes first?", "Where did my money go this month?", "What moved on the NSE today, and why?"] },
  { name: "See it drawn", asks: ["Show my sleep against my steps", "Show my spending by day of the week", "How has INFY done over five years?"] },
  { name: "Have it done", asks: ["Plan my day", "Draw my week as columns on a board", "Remind me to call home at 7 this evening"] },
];

/** The whole-page version of the panel beside every other page. */
export function ChatView({ threadId, initialMessages, initialAsk }: { threadId: string; initialMessages: UIMessage[]; initialAsk?: string }) {
  const router = useRouter(), first = useRef(!initialMessages.length);
  const chat = useTalk({
    id: threadId, initial: initialMessages, page: false, thread: async () => threadId,
    // The address first: read again without it, the page would open a new, empty chat over this one.
    onDone: () => { if (first.current) { first.current = false; history.replaceState(null, "", `/chat?t=${threadId}`); setTimeout(() => router.refresh(), 2500); } },
  });
  const sent = useRef(false);
  useEffect(() => { if (initialAsk && !sent.current) { sent.current = true; void chat.sendMessage({ text: initialAsk }); } }, [initialAsk]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Talk chat={chat} autoFocus blank={(say) => initialAsk ? null : (
      <div className="rt-start">
        <Scenery plate="coast"><div><h1 className="k-h1">What do you want to know?</h1><p className="k-sub">It answers from what you have written down, and draws it when that says it better. Drop in a photo of a bill or a timetable and it will read that too.</p></div></Scenery>
        <div className="rt-ways">{WAYS.map((w) => <section key={w.name}><h2>{w.name}</h2><ul>{w.asks.map((a) => <li key={a}><button onClick={() => say(a)}>{a}</button></li>)}</ul></section>)}</div>
      </div>
    )} />
  );
}
