"use client";

/**
 * Three more things the middle of the console can be: the exchange as a city,
 * the vault as towers, and one product on a plinth. The same objects their own
 * pages open with, here to be watched from the dashboard.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Empty } from "@/components/pane";
import { kindAt, type Group, type Register } from "@/core/assets";
import type { Overview } from "@/core/crowler";
import type { Card } from "@/core/products";
import type { Watched } from "@/core/stocks/watch";
import { Vault, type Stood } from "@/features/assets/vault";
import { Skyline, type Row } from "@/features/crowler/skyline";
import { Hologram } from "@/features/products/hologram";
import { useFeed } from "@/lib/feed";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import "../stages.css";

const Say = ({ big, bad, lines }: { big: string; bad?: boolean; lines: (string | false | null | undefined | 0)[] }) => (
  <div className="stg-say"><b className={bad ? "down" : ""}>{big}</b>{lines.filter(Boolean).map((l) => <span key={String(l)}>{l}</span>)}</div>
);
const NONE: ReadonlySet<string> = new Set();

export function MarketStage() {
  const go = useRouter();
  const o = useFeed<Overview>("/api/crowler?limit=12", { everyMs: 30 * 60_000 });
  const f = useFeed<{ date: string | null; rows: Row[] }>("/api/crowler?view=market", { everyMs: 60 * 60_000 });
  const eyes = useFeed<Watched[]>("/api/company", { everyMs: 10 * 60_000, scopes: ["stocks"] });
  const watched = useMemo(() => new Set(eyes.data?.map((w) => w.symbol)), [eyes.data]), mine = useMemo(() => (o.data ? new Set(o.data.mine.map((m) => m.symbol)) : NONE), [o.data]);
  const b = o.data?.breadth;
  if (!f.data?.rows.length) return <Empty reason={f.loading ? "Raising the towers" : "The stock crawler isn't answering"} action={f.loading ? undefined : "Open Stocks"} href="/crowler" />;
  return (
    <div className="stg">
      {b && <Say big={b.up >= b.down ? `${b.up.toLocaleString("en-IN")} rose` : `${b.down.toLocaleString("en-IN")} fell`} bad={b.down > b.up} lines={[`${(b.up >= b.down ? b.down : b.up).toLocaleString("en-IN")} went the other way`, watched.size > 0 && `watching ${watched.size}`]} />}
      <Skyline rows={f.data.rows} mine={mine} watched={watched} on={null} open={(s) => go.push(`/crowler?s=${encodeURIComponent(s)}`)} />
    </div>
  );
}

export function VaultStage() {
  const go = useRouter();
  const f = useFeed<{ register: Register }>("/api/assets", { everyMs: 300_000, scopes: ["assets", "budget"] }), r = f.data?.register;
  const stood = useMemo<Stood[]>(() => (r ? [
    ...r.items.filter((x) => !["cover", "regular"].includes(kindAt(x.kind)!.group)).map((x) => ({ id: x.id, name: x.name, group: kindAt(x.kind)!.group, now: x.worth.now, days: x.due[0]?.days ?? null, what: x.due[0]?.what ?? null })),
    ...(r.shares.count ? [{ id: "shares", name: "Shares", group: "invested" as Group, now: r.shares.now, days: null, what: null }] : []),
  ] : []), [r]);
  if (!r) return <Empty reason={f.loading ? "Opening the vault" : "The register could not be read"} />;
  if (!stood.length) return <Empty reason="Nothing in the vault yet" action="Put something in" href="/assets?add=1" />;
  return (
    <div className="stg">
      <Say big={rupees(r.net, 0)} lines={[r.owed > 0 && `${rupees(r.owed, 0)} owed`, r.monthly > 0 && `${rupees(r.monthly, 0)} leaves each month`]} />
      <Vault of={stood} on={null} look={null} open={(id) => go.push(id === "shares" ? "/portfolio" : "/assets")} />
    </div>
  );
}

export function ProductStage() {
  const go = useRouter();
  const f = useFeed<Card[]>("/api/products", { everyMs: 180_000, scopes: ["products"] });
  const [i, setI] = useState(0), all = f.data ?? [], n = all.length, p = all[((i % n) + n) % n];
  if (!p) return <Empty reason={f.loading ? "Reading the bench" : f.failed ? "The products could not be read" : "No products yet"} action={f.loading || f.failed ? undefined : "Add one"} href="/products?add=1" />;
  const open = p.work.filter((w) => w.what !== "release" && w.lane !== "done").length, turn = (by: number) => { setI((x) => x + by); sound.detent(); };
  return (
    <div className="stg">
      <Say big={p.name} bad={p.uptime?.up === false} lines={[p.flags[0]?.text, open > 0 && `${open} to do`, p.trading.sold30 > 0 && `${p.trading.sold30} sold this month`]} />
      <Hologram key={p.id} of={p} hover={null} open={() => go.push(`/products?p=${p.id}`)} />
      <div className="stg-turn">
        {n > 1 && <button onClick={() => turn(-1)} aria-label="The one before"><ChevronLeft aria-hidden /></button>}
        <button onClick={() => go.push(`/products?p=${p.id}`)}>Open {p.name}</button>
        {n > 1 && <button onClick={() => turn(1)} aria-label="The next one"><ChevronRight aria-hidden /></button>}
      </div>
    </div>
  );
}
