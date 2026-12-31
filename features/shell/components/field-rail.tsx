"use client";

/**
 * The rail.
 *
 * Icons until you ask for the words: the places that get opened every day,
 * grouped by what they are about, and one key to widen it. The pages next to
 * the one you are on are across the top (FieldBar).
 *
 * On a phone it is the bottom bar, and a bottom bar holds five things.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Brain, CalendarDays, CandlestickChart, Code2, GraduationCap, HeartPulse,
  House, LayoutGrid, ListTodo, Mail, Map, Newspaper, PanelLeft, PenLine, Repeat, Settings, Sunrise, Wallet, type LucideIcon,
} from "lucide-react";
import { useShellStore } from "@/features/shell/store";
import { usePulse } from "@/features/pulse/use-pulse";
import { sound } from "@/lib/sound";
import { AddButton } from "@/features/add/host";

interface Stop { href: string; label: string; icon: LucideIcon; phone?: boolean }

const GROUPS: Stop[][] = [
  [
    { href: "/dashboard", label: "Home", icon: House, phone: true },
    { href: "/morning", label: "Morning", icon: Sunrise },
    { href: "/news", label: "News", icon: Newspaper },
    { href: "/workspace", label: "Tasks", icon: ListTodo },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/mail", label: "Mail", icon: Mail },
  ],
  [
    { href: "/crowler", label: "Stocks", icon: CandlestickChart, phone: true },
    { href: "/budget", label: "Money", icon: Wallet },
    { href: "/health", label: "Health", icon: Activity, phone: true },
    { href: "/habits", label: "Habits", icon: Repeat },
  ],
  [
    { href: "/code", label: "Code", icon: Code2 },
    { href: "/study", label: "Study", icon: GraduationCap },
    { href: "/board", label: "Boards", icon: PenLine },
    { href: "/memory", label: "Memory", icon: Brain },
    { href: "/atlas", label: "Maps", icon: Map },
  ],
];

export function Mark({ size = 20 }: { size?: number }) {
  // The stack from the home screen, small: three planes, seen from above.
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M10 1.8 18 6l-8 4.2L2 6z" fill="currentColor" />
      <path d="m2 10 8 4.2L18 10M2 14l8 4.2 8-4.2" />
    </svg>
  );
}

export function FieldRail() {
  const path = usePathname();
  const wide = useShellStore((s) => s.sidebarExpanded);
  const toggle = useShellStore((s) => s.toggleSidebar);
  const { pulse } = usePulse();
  const faults = pulse?.lines.filter((l) => l.state === "down").length ?? 0;
  // The width is remembered in localStorage, which the server cannot see.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const open = ready && wide;

  const stop = (s: Stop) => {
    const on = path === s.href || path.startsWith(`${s.href}/`);
    return (
      <Link
        href={s.href} className={`fl-stop${on ? " on" : ""}${s.phone ? "" : " fl-wideonly"}`}
        aria-current={on ? "page" : undefined} aria-label={s.label} title={open ? undefined : s.label}
        onPointerEnter={() => sound.hover()}
      >
        <s.icon strokeWidth={1.6} aria-hidden /><span className="fl-t">{s.label}</span>
      </Link>
    );
  };

  return (
    <nav className={`fl${open ? " wide" : ""}`} aria-label="Primary">
      <Link href="/dashboard" className="fl-mark" aria-label="SAGE home"><Mark size={21} /><span className="fl-t">SAGE</span></Link>
      <ul className="fl-list">
        {GROUPS.map((g, i) => (
          <li key={i} style={{ display: "contents" }}>
            {i > 0 && <span className="fl-gap" aria-hidden />}
            {g.map((s) => <span key={s.href} style={{ display: "contents" }}>{stop(s)}</span>)}
          </li>
        ))}
        {/* In the middle of the bar on a phone, where a thumb already is. The bar at the top has it elsewhere. */}
        <li style={{ display: "contents" }}><AddButton className="fl-stop fl-add" text="Add" /></li>
        <li style={{ display: "contents" }}>
          <button className="fl-stop fl-all" onClick={() => window.dispatchEvent(new Event("sage:open-core"))} aria-label="All pages" title={open ? undefined : "All pages"}>
            <LayoutGrid strokeWidth={1.6} aria-hidden /><span className="fl-t">All</span>
          </button>
        </li>
      </ul>
      <div className="fl-foot">
        <Link href="/pulse" className={`fl-stop${path === "/pulse" ? " on" : ""}`} aria-label={faults ? `Pulse, ${faults} down` : "Pulse"} title={open ? undefined : "Pulse"}>
          <HeartPulse strokeWidth={1.6} aria-hidden />{faults > 0 && <i className="fl-dot" />}<span className="fl-t">Pulse</span>
        </Link>
        <Link href="/settings" className={`fl-stop${path === "/settings" ? " on" : ""}`} aria-label="Settings" title={open ? undefined : "Settings"}>
          <Settings strokeWidth={1.6} aria-hidden /><span className="fl-t">Settings</span>
        </Link>
        <button className="fl-stop" onClick={toggle} aria-label={open ? "Hide labels" : "Show labels"} aria-expanded={open} title={open ? undefined : "Show labels"}>
          <PanelLeft strokeWidth={1.6} aria-hidden /><span className="fl-t">Collapse</span>
        </button>
      </div>
    </nav>
  );
}
