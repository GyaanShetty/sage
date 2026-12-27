"use client";

/** What you own, what you run and what you're learning, as three panes. One request feeds all of them. */

import Link from "next/link";
import { Empty, Pane } from "@/components/pane";
import type { Registers } from "@/core/registers";
import { useFeed } from "@/lib/feed";
import { rupees } from "@/lib/money";
import "../register-panes.css";

const useRegisters = () => useFeed<Registers>("/api/registers", { everyMs: 300_000, scopes: ["assets", "budget", "products", "school", "practice"] });
const Go = ({ href, children }: { href: string; children: string }) => <Link className="pane-go" href={href}>{children}</Link>;
const signed = (n: number) => (Math.abs(n) < 0.05 ? "level" : `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);

export function VaultPane({ n, wide }: { n?: number; wide?: boolean }) {
  const f = useRegisters(), v = f.data?.vault;
  const past = v?.past ?? [], lo = Math.min(...past.map((p) => p.net)), hi = Math.max(...past.map((p) => p.net));
  return (
    <Pane n={n} title="Vault" status={<Go href="/assets">{v?.count ? `${v.count} THINGS` : "OPEN"}</Go>}>
      {!v ? <Empty reason={f.loading ? "Opening the vault" : "The vault could not be read"} /> : !v.count ? <Empty reason="Nothing in the vault yet" action="Put something in" href="/assets?add=1" /> : (
        <div className="rgp">
          <div className="rgp-top"><b>{rupees(v.net, 0)}</b>{past.length > 2 && hi > lo && <svg viewBox="0 0 100 26" preserveAspectRatio="none" role="img" aria-label={`From ${rupees(past[0].net, 0)} to ${rupees(v.net, 0)}`}><polyline points={past.map((p, i) => `${(i / (past.length - 1)) * 100},${24 - ((p.net - lo) / (hi - lo)) * 22}`).join(" ")} /></svg>}</div>
          <p>{[v.owed > 0 && `${rupees(v.owed, 0)} owed`, v.monthly > 0 && `${rupees(v.monthly, 0)} a month goes out`].filter(Boolean).join(", ") || "Nothing owed"}</p>
          <ul>{v.dates.slice(0, wide ? 8 : 4).map((d) => <li key={`${d.item}${d.what}`}><Link href="/assets"><span>{d.name}, {d.what}</span><i className={d.late ? "down" : d.days <= 7 ? "soon" : ""}>{d.say}</i></Link></li>)}</ul>
        </div>
      )}
    </Pane>
  );
}

export function ProductsPane({ n, wide }: { n?: number; wide?: boolean }) {
  const f = useRegisters(), list = f.data?.products, down = list?.filter((p) => p.up === false).length ?? 0;
  return (
    <Pane n={n} title="Products" live={down > 0} alert={down ? "danger" : undefined} status={<Go href="/products">{down ? `${down} DOWN` : list?.length ? `${list.length} FINE` : "OPEN"}</Go>}>
      {!list ? <Empty reason={f.loading ? "Reading the bench" : "The products could not be read"} /> : !list.length ? <Empty reason="Nothing on the bench yet" action="Add a product" href="/products?add=1" /> : (
        <div className="rgp"><ul>{list.slice(0, wide ? 9 : 5).map((p) => {
          const f = p.flags[0];
          return <li key={p.id}><Link href={`/products?p=${p.id}`}><span><em className={p.up === null ? "" : p.up ? "up" : "down"} aria-label={p.up === null ? undefined : p.up ? "Answering" : "Down"} />{p.name}</span><i className={f?.late ? "down" : ""}>{f?.text.toLowerCase() ?? (p.open ? `${p.open} to do` : p.sold30 ? `${p.sold30} sold` : p.stage)}</i>{p.now && <small>{p.now}</small>}</Link></li>;
        })}</ul></div>
      )}
    </Pane>
  );
}

export function SchoolPane({ n }: { n?: number }) {
  const f = useRegisters(), s = f.data?.school;
  return (
    <Pane n={n} title="Market school" status={<Go href="/learn">{s ? `${s.learned} OF ${s.total}` : "OPEN"}</Go>}>
      {!s ? <Empty reason={f.loading ? "Finding your place" : "The school could not be read"} /> : (
        <div className="rgp">
          <div className="rgp-cells" role="img" aria-label={`${s.learned} of ${s.total} lessons learned`}>{Array.from({ length: s.total }, (_, i) => <u key={i} className={i < s.learned ? "on" : ""} />)}</div>
          <ul>
            {s.due > 0 && <li><Link href="/learn"><span>Going stale</span><i className="soon">{s.due} to revise</i></Link></li>}
            {s.next && <li><Link href={`/learn?l=${s.next.id}`}><span>{s.next.title}</span><i>next</i></Link></li>}
            {s.account ? <li><Link href="/learn?tab=practice"><span>Practice account, {s.account.trades} trade{s.account.trades === 1 ? "" : "s"}</span><i className={s.account.gainPct <= -0.05 ? "down" : s.account.gainPct >= 0.05 ? "up" : ""}>{signed(s.account.gainPct)}</i></Link></li> : <li><Link href="/learn?tab=practice"><span>Trade with ₹10 lakh that isn&apos;t real</span><i>start</i></Link></li>}
            <li><Link href="/learn?tab=blind"><span>Guess what a chart did next</span><i>play</i></Link></li>
          </ul>
        </div>
      )}
    </Pane>
  );
}
