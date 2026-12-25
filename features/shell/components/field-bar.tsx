"use client";

/** Where you are, the one box that finds anything, and the standing figures. */

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { TZ } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { usePulse } from "@/features/pulse/use-pulse";
import { LookSwitch } from "@/components/look";
import { useShellStore } from "@/features/shell/store";
import { PAGES } from "./pages";

interface Quote { symbol: string; price: number; change24h: number }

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
  const openPalette = useShellStore((s) => s.setPaletteOpen);
  const weather = useFeed<{ temp: number }>("/api/weather", { everyMs: 15 * 60_000 });
  const quotes = useFeed<Quote[]>("/api/markets", { everyMs: 5 * 60_000 });
  const { pulse, failed } = usePulse();
  const page = PAGES.find((p) => path === p.href) ?? PAGES.find((p) => path.startsWith(`${p.href}/`));
  const title = path === "/dashboard" ? "Home" : page?.label ?? "SAGE";
  const faults = pulse?.lines.filter((l) => l.state === "down").length ?? 0;
  const state = failed ? "down" : pulse ? (faults ? "down" : pulse.state === "watch" ? "watch" : "ok") : "";

  return (
    <header className="fb">
      <h2 className="fb-title">{title}</h2>
      <button className="fb-find" onClick={() => { sound.tick(); openPalette(true); }}>
        <Search size={16} strokeWidth={1.75} aria-hidden /><span>Search or ask anything</span><kbd>⌘K</kbd>
      </button>
      <div className="fb-quotes">
        {(Array.isArray(quotes.data) ? quotes.data : []).slice(0, 4).map((q) => (
          <Link key={q.symbol} href="/markets" className="fb-q">
            <i>{q.symbol}</i>{q.price.toLocaleString("en-US", { maximumFractionDigits: q.price > 100 ? 0 : 2 })}
            <span className={q.change24h >= 0 ? "up" : "dn"}>{q.change24h >= 0 ? "▲" : "▽"} {Math.abs(q.change24h).toFixed(1)}%</span>
          </Link>
        ))}
      </div>
      <div className="fb-now">
        {weather.data && <span className="fb-temp">{Math.round(weather.data.temp)}°</span>}
        <Now />
        <Link href="/pulse" className={`fb-state ${state}`}>
          {failed ? "No answer" : !pulse ? "Checking" : faults ? `${faults} down` : pulse.state === "watch" ? "Needs a look" : "All running"}
        </Link>
        <LookSwitch />
      </div>
    </header>
  );
}
