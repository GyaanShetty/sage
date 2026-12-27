"use client";

import { Box } from "@/components/page";
import type { Watched } from "@/core/stocks/watch";
import { money, pct, tone } from "./say";

export function Watching({ list, on, open }: { list: Watched[] | null; on: string | null; open: (s: string) => void }) {
  return (
    <Box title="Watching" n={list?.length ? "since you started" : undefined} className="cw-eye">
      {!list?.length ? <p className="cw-note">Open a company and press Watch. You&apos;ll be asked why, and this shows what it did since.</p> : (
        <ul>
          {list.map((w) => (
            <li key={w.id}>
              <button onClick={() => open(w.symbol)} aria-pressed={on === w.symbol}>{w.symbol}</button>
              <span>{w.price === null ? "no price" : money(w.price)}</span>
              <span className={w.since === null ? "" : tone(w.since)}>{w.since === null ? "" : pct(w.since, 1)}</span>
              {w.why && <p>{w.why}</p>}
            </li>
          ))}
        </ul>
      )}
    </Box>
  );
}
