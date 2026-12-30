"use client";

/**
 * The one bar.
 *
 * There were four strips above every page and two below, and between them they
 * gave the name of the page three times and the time four. This is all of what
 * they said, once: the way to everything, the prices, the time, whether
 * anything is broken, and the pages next door to this one.
 */

import { AskButton } from "@/features/ask/panel";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mic, SunMedium } from "lucide-react";
import { APP_NAME, TZ } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { Reactor } from "@/components/reactor";
import { LookSwitch } from "@/components/look";
import { TickerTape } from "@/components/ticker-tape";
import { usePulse } from "@/features/pulse/use-pulse";
import { useShellStore } from "@/features/shell/store";
import { PAGES, pageAt } from "./pages";
import "./instrument-bar.css";

const parts = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o }).format(d);

function Clock() {
  // In an effect: a clock rendered on the server is wrong before it paints.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <time className="ib-clock">
      <span>{now ? parts(now, { weekday: "short", day: "numeric", month: "short" }) : " "}</span>
      <b>{now ? parts(now, { hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--"}<i>{now ? `:${parts(now, { second: "2-digit" }).padStart(2, "0")}` : ":--"}</i></b>
    </time>
  );
}

/** What voice is doing, so the button says it as well as starting it. */
export function VoiceButton({ className = "ib-b" }: { className?: string }) {
  const [state, setState] = useState("off");
  useEffect(() => {
    const on = (e: Event) => setState(String((e as CustomEvent).detail));
    window.addEventListener("sage:voice-state", on);
    return () => window.removeEventListener("sage:voice-state", on);
  }, []);
  return (
    <button className={className} data-voice={state} disabled={state !== "off"} onClick={() => window.dispatchEvent(new CustomEvent("sage:engage-voice"))} aria-label="Talk to SAGE" title="Talk to SAGE">
      <Mic size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export function StatusChip() {
  const { pulse, failed } = usePulse();
  const down = pulse?.lines.filter((l) => l.state === "down") ?? [];
  const state = failed || down.length ? "down" : !pulse ? "" : pulse.state === "watch" ? "watch" : "ok";
  const text = failed ? "No answer" : !pulse ? "Checking" : down.length ? `${down.length} down` : pulse.state === "watch" ? "Needs a look" : "All running";
  return <Link href="/pulse" className={`ib-state ${state}`} title={down.map((l) => `${l.label}: ${l.value}`).join("\n") || undefined}>{text}</Link>;
}

export function InstrumentBar() {
  const path = usePathname();
  const open = useShellStore((s) => s.setCoreOpen);
  const weather = useFeed<{ temp: number }>("/api/weather", { everyMs: 15 * 60_000 });
  const here = pageAt(path) ?? PAGES[0];
  const tabs = useRef<HTMLElement>(null);
  const show = () => { sound.tick(); open(true); };

  useEffect(() => {
    const row = tabs.current, on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    // Only sideways: scrollIntoView would move the page under it too.
    if (row && on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2;
  }, [path]);

  return (
    <header className="ib">
      <div className="ib-top">
        <button className="ib-mark" onClick={show} aria-label="Open the Core" title="Everything (⌘K)">
          <Reactor className="ib-re" level={0.12} kick={path} /><span>{APP_NAME}</span>
        </button>
        <button className="ib-cmd lock" onClick={show}><i aria-hidden>›</i><span>Go anywhere, find anything, or say what to do</span><kbd>⌘K</kbd></button>
        <div className="ib-tape"><TickerTape /></div>
        {weather.data && <span className="ib-temp" title="Outside"><SunMedium size={14} strokeWidth={1.75} aria-hidden />{Math.round(weather.data.temp)}°</span>}
        <Clock />
        <StatusChip />
        <AskButton className="ib-b ib-ask" />
        <VoiceButton />
        <LookSwitch />
      </div>
      <nav className="ib-near" ref={tabs} aria-label={`${here.group.toLowerCase()} pages`}>
        <span className="ib-group">{here.group.toLowerCase()}</span>
        {PAGES.filter((p) => p.group === here.group).map((p) => (
          <Link key={p.href} href={p.href} aria-current={p.href === here.href ? "page" : undefined} onPointerEnter={() => sound.hover()}>
            <p.icon size={13} strokeWidth={1.75} aria-hidden />{p.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
