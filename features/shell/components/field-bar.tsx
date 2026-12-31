"use client";

/** The pages next to this one, the box that finds anything, and the time. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { TZ } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { usePulse } from "@/features/pulse/use-pulse";
import { LookSwitch } from "@/components/look";
import { useShellStore } from "@/features/shell/store";
import { FocusChip } from "@/features/focus/focus-bits";
import { SoundChip } from "@/features/sound/host";
import { PAGES, pageAt } from "./pages";
import { AskButton } from "@/features/ask/host";
import { AddButton } from "@/features/add/host";
import { VoiceButton } from "./voice-button";

function Now() {
  // In an effect: a clock rendered on the server is wrong before it paints.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);
  const f = (o: Intl.DateTimeFormatOptions) => (now ? new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o }).format(now) : "");
  return (
    <>
      <span className="fb-day">{f({ weekday: "short", day: "numeric", month: "short" })}</span>
      <b>{f({ hour: "2-digit", minute: "2-digit", hour12: false }) || "··:··"}</b>
    </>
  );
}

export function FieldBar() {
  const path = usePathname();
  const open = useShellStore((s) => s.setCoreOpen);
  const weather = useFeed<{ temp: number }>("/api/weather", { everyMs: 15 * 60_000 });
  const { pulse, failed } = usePulse();
  const here = pageAt(path);
  const near = PAGES.filter((p) => p.group === (here?.group ?? "NOW"));
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = tabs.current, on = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [path]);
  const faults = pulse?.lines.filter((l) => l.state === "down").length ?? 0;
  const state = failed ? "down" : pulse ? (faults ? "down" : pulse.state === "watch" ? "watch" : "ok") : "";

  return (
    <header className="fb">
      <nav className="fb-tabs" ref={tabs} aria-label="Pages next to this one">
        {near.map((p) => <Link key={p.href} href={p.href} aria-current={p === here ? "page" : undefined} onPointerEnter={() => sound.hover()}>{p.label}</Link>)}
      </nav>
      <button className="fb-find" onClick={() => { sound.tick(); open(true); }} aria-label="Search">
        <Search size={16} strokeWidth={1.6} aria-hidden /><span>Search</span><kbd>⌘K</kbd>
      </button>
      <AddButton className="fb-add" />
      <AskButton className="fb-ask" />
      <div className="fb-now">
        <FocusChip />
        <SoundChip />
        {weather.data && <span className="fb-temp">{Math.round(weather.data.temp)}°</span>}
        <Now />
        <Link href="/pulse" className={`fb-state ${state}`}>
          {failed ? "No answer" : !pulse ? "Checking" : faults ? `${faults} down` : pulse.state === "watch" ? "Needs a look" : "All running"}
        </Link>
        <VoiceButton className="look-sw" />
        <LookSwitch />
      </div>
    </header>
  );
}
