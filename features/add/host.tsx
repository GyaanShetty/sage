"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { Plus } from "lucide-react";
import { sound } from "@/lib/sound";
import { useAdd } from "./store";

const load = () => import("./sheet");
const Sheet = dynamic(load, { ssr: false });
const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); };

/** One way to write anything down, on every page. */
export function AddButton({ className, text }: { className: string; text?: string }) {
  const show = useAdd((s) => s.show);
  return <button className={className} onPointerEnter={() => void load()} onFocus={() => void load()} onClick={() => { sound.tick(); show(); }} aria-label="Add something" title="Add something (+)" aria-haspopup="dialog"><Plus aria-hidden />{text && <span className="fl-t">{text}</span>}</button>;
}

export function AddHost() {
  const { open, show } = useAdd();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "+" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !document.querySelector("dialog[open]") && !(e.target as Element | null)?.closest?.(".bd, .wm")) { e.preventDefault(); show(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [show]);
  return open ? <Sheet /> : null;
}
