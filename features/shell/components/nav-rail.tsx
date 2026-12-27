"use client";

/**
 * The left rail: the ten places opened every day, eight on a phone, where it is
 * the bottom bar and already full. Names and icons come from the page list, so
 * a place has one name wherever it is written. The Core has all the others.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Aperture } from "lucide-react";
import { sound } from "@/lib/sound";
import { useShellStore } from "@/features/shell/store";
import { PAGES } from "./pages";

/** `wide` is left off the phone. */
const STOPS: { href: string; wide?: boolean }[] = [
  { href: "/dashboard" }, { href: "/workspace" }, { href: "/calendar", wide: true }, { href: "/habits" }, { href: "/mail", wide: true },
  { href: "/markets" }, { href: "/crowler" }, { href: "/sitrep", wide: true }, { href: "/atlas" }, { href: "/memory", wide: true },
];

export function NavRail() {
  const path = usePathname();
  const open = useShellStore((s) => s.setCoreOpen);

  return (
    <nav className="rail" aria-label="Primary">
      <ul className="rail-list">
        {STOPS.map(({ href, wide }) => {
          const p = PAGES.find((x) => x.href === href);
          if (!p) return null;
          const on = path === href || path.startsWith(`${href}/`);
          return (
            <li key={href} className={wide ? "rail-wide" : undefined}>
              <Link
                href={href} className={`rail-stop${on ? " on" : ""}`} aria-current={on ? "page" : undefined}
                // The label is hidden on narrow screens, and hidden text names nothing.
                aria-label={p.label} onPointerEnter={() => sound.hover()}
              >
                <p.icon className="rail-ico" strokeWidth={1.5} aria-hidden />
                <span className="rail-lbl">{p.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <button className="rail-stop rail-all" onClick={() => { sound.tick(); open(true); }} aria-label="All pages">
        <Aperture className="rail-ico" strokeWidth={1.5} aria-hidden />
        <span className="rail-lbl">All</span>
      </button>
    </nav>
  );
}
