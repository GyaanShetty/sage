"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/config";
import { sound } from "@/lib/sound";
import { useAsk } from "./store";
import "./ask.css";

// The talk, its markdown and the streaming come to more than most pages do.
const load = () => import("./panel");
const Panel = dynamic(load, { ssr: false, loading: () => <aside className="ak" aria-label={`Ask ${APP_NAME}`} aria-busy /> });

/** The way in from the bar. */
export function AskButton({ className }: { className: string }) {
  const { open, set } = useAsk(), path = usePathname();
  // It is the whole page there already.
  if (path.startsWith("/chat")) return null;
  return <button className={className} aria-pressed={open} aria-expanded={open} onPointerEnter={() => void load()} onFocus={() => void load()} onClick={() => { sound.tick(); set({ open: !open }); }} aria-label={open ? `Close ${APP_NAME}` : `Ask ${APP_NAME} about this page`} title={`Ask ${APP_NAME} (Ctrl J)`}><Sparkles size={16} strokeWidth={1.7} aria-hidden /><span>Ask {APP_NAME}</span></button>;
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
