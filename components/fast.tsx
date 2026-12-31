"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { enlarge } from "@/features/ask/narrow";
import { growOf } from "@/lib/ease";
import { useEase } from "@/lib/use-ease";
import { warm, watchWrites } from "@/lib/share";

/** Hovering this long means it. Sweeping the pointer across the rail doesn't. */
const MEANT = 65;

/**
 * Pages opening quickly, and at the size asked for.
 *
 * A link pointed at, touched or tabbed to is about to be followed, so what its
 * page will ask for is asked for then. By the time the finger is up it has
 * usually come back.
 */
export function Fast() {
  const ease = useEase(), path = usePathname();
  useEffect(() => { enlarge(growOf(ease)); return () => enlarge(1); }, [ease]);
  useEffect(() => {
    watchWrites();
    let timer = 0;
    const to = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='/']"), href = a?.getAttribute("href");
      window.clearTimeout(timer);
      if (!href || href.split(/[?#]/)[0] === location.pathname) return;
      if (e.type === "pointerover" || e.type === "focusin") timer = window.setTimeout(() => warm(href), MEANT); else warm(href);
    };
    const at = { passive: true, capture: true } as const, on = ["pointerover", "focusin", "pointerdown"] as const;
    on.forEach((k) => document.addEventListener(k, to, at));
    return () => { window.clearTimeout(timer); on.forEach((k) => document.removeEventListener(k, to, at)); };
  }, []);
  // A new page starts at the top of itself for whoever is reading it with a keyboard or a voice.
  useEffect(() => { const m = document.querySelector("main"); if (m && !m.hasAttribute("tabindex")) m.tabIndex = -1; }, [path]);
  return null;
}
