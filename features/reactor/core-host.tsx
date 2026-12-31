"use client";

import { isCalm } from "@/lib/ease";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useShellStore } from "@/features/shell/store";
import { ALIASES, PAGES, pageAt } from "@/features/shell/components/pages";
import { findPage } from "@/lib/command";
import { visited } from "./recent";

const load = () => import("./core");
const Core = dynamic(load, { ssr: false });

/**
 * The one listener for every way of asking for the Core: the key, the button,
 * voice, a hand in front of the camera. The Core itself is fetched once the
 * page has gone quiet, so opening it is still instant.
 */
export function CoreHost() {
  const open = useShellStore((s) => s.coreOpen);
  const setOpen = useShellStore((s) => s.setCoreOpen);
  const router = useRouter();
  const path = usePathname();
  const [steer, setSteer] = useState<{ slot: number; at: number } | null>(null);
  const closed = useCallback(() => { setOpen(false); setSteer(null); }, [setOpen]);

  useEffect(() => { const p = pageAt(path); if (p) visited(p.href); }, [path]);
  useEffect(() => { const id = window.setTimeout(() => void load(), 2500); return () => window.clearTimeout(id); }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (useShellStore.getState().coreOpen) window.dispatchEvent(new Event("sage:nav-close")); else show();
    };
    const steerTo = (e: Event) => {
      const page = findPage(String((e as CustomEvent).detail ?? ""), PAGES, ALIASES);
      if (!page) return;
      if (isCalm()) { router.push(page.href); return; }
      setSteer({ slot: PAGES.indexOf(page), at: Date.now() });
      show();
    };
    const picture = (e: Event) => {
      const what = String((e as CustomEvent).detail ?? ""); if (!what) return;
      if (location.pathname === "/dashboard") window.dispatchEvent(new CustomEvent("sage:become", { detail: what })); else router.push(`/dashboard?become=${encodeURIComponent(what)}`);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("sage:picture", picture);
    window.addEventListener("sage:open-core", show);
    window.addEventListener("sage:nav-open", show);
    window.addEventListener("sage:navigate", steerTo);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("sage:picture", picture);
      window.removeEventListener("sage:open-core", show);
      window.removeEventListener("sage:nav-open", show);
      window.removeEventListener("sage:navigate", steerTo);
    };
  }, [router, setOpen]);

  return open ? <Core steer={steer} onClosed={closed} /> : null;
}
