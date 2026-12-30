"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { MessageSquare, PanelRightClose, Plus, Sparkles } from "lucide-react";
import { waysIn } from "@/core/ask";
import { pageAt } from "@/features/shell/components/pages";
import { APP_NAME } from "@/lib/config";
import { sound } from "@/lib/sound";
import { narrow } from "./narrow";
import { useAsk } from "./store";
import { Talk } from "./talk";
import { useTalk } from "./use-ask";
import "./ask.css";

/** The way in from the bar. */
export function AskButton({ className }: { className: string }) {
  const { open, set } = useAsk(), path = usePathname();
  // It is the whole page there already.
  if (path.startsWith("/chat")) return null;
  return <button className={className} aria-pressed={open} aria-expanded={open} onClick={() => { sound.tick(); set({ open: !open }); }} aria-label={open ? `Close ${APP_NAME}` : `Ask ${APP_NAME} about this page`} title={`Ask ${APP_NAME} (Ctrl J)`}><Sparkles size={16} strokeWidth={1.7} aria-hidden /><span>Ask {APP_NAME}</span></button>;
}

function Panel() {
  const { quote, say, thread, set } = useAsk(), path = usePathname(), here = pageAt(path);
  const held = useRef(thread), [ready, setReady] = useState(!thread);
  const chat = useTalk({
    id: "side", page: true,
    thread: useCallback(async () => {
      if (held.current) return held.current;
      const id = (await fetch("/api/thread", { method: "POST" }).then((r) => r.json()).catch(() => null))?.data?.id ?? null;
      held.current = id; useAsk.getState().set({ thread: id });
      return id;
    }, []),
  });
  const { setMessages, sendMessage } = chat;

  // Before the first paint with the panel in it, so the page moves once.
  useLayoutEffect(narrow, []);

  // What was being talked about before the page was loaded again.
  useEffect(() => {
    if (!held.current) return;
    let live = true;
    fetch(`/api/thread?id=${encodeURIComponent(held.current)}`).then((r) => r.json()).catch(() => null).then((j) => {
      if (!live) return;
      if (j?.ok) setMessages(j.data.messages); else if (j) { held.current = null; set({ thread: null }); }
      setReady(true);
    });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ready && say) { set({ say: "" }); void sendMessage({ text: say }); } }, [ready, say]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = () => { void chat.stop(); held.current = null; set({ thread: null, quote: "" }); setMessages([]); sound.tick(); };
  return (
    <aside className="ak" aria-label={`Ask ${APP_NAME}`} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); set({ open: false }); } }}>
      <header className="ak-top">
        <h2>{APP_NAME}</h2><span>{here ? `reading ${here.label}` : "reading this page"}</span>
        <button onClick={fresh} disabled={!chat.messages.length} aria-label="Start again" title="Start again"><Plus aria-hidden /></button>
        <Link href={thread ? `/chat?t=${thread}` : "/chat"} onClick={() => set({ open: false })} aria-label="Open in Chat" title="Open in Chat"><MessageSquare aria-hidden /></Link>
        <button onClick={() => set({ open: false })} aria-label="Close" title="Close (Ctrl J)"><PanelRightClose aria-hidden /></button>
      </header>
      {ready ? (
        <Talk chat={chat} quote={quote} onQuote={(q) => set({ quote: q })} autoFocus={!matchMedia("(pointer: coarse)").matches || !!quote} place="Ask about this page, or anything"
          blank={(go) => (
            <div className="ak-blank">
              <p>It can see what is on {here?.label ?? "this page"}, and everything else you have written down.</p>
              <ul>{waysIn(path).map((w) => <li key={w}><button onClick={() => go(w)}>{w}</button></li>)}</ul>
              <small><span className="mouse">Pick out any words on the page to ask about just those. </span>Add a photo or a PDF and it reads that too.</small>
            </div>
          )} />
      ) : <p className="ak-wait pad">Picking up where you were</p>}
    </aside>
  );
}

/** Beside every page, and the same talk on all of them. */
export function AskHost() {
  const { open, set } = useAsk(), path = usePathname(), [up, setUp] = useState(false);
  useEffect(() => {
    // Kept open between visits where there is room beside the page. Over the page, it waits to be asked.
    if (!matchMedia("(min-width: 1340px)").matches) set({ open: false });
    setUp(true);
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j" && !location.pathname.startsWith("/chat")) { e.preventDefault(); set({ open: !useAsk.getState().open }); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [set]);
  if (!up || !open || path.startsWith("/chat")) return null;
  return <><button className="ak-veil" onClick={() => set({ open: false })} aria-label="Close" tabIndex={-1} /><Panel /></>;
}
