"use client";

/**
 * Two panes for what arrived after the wall was laid out: the crawler's daily
 * reading of the whole NSE, and habits. Rows, not cards. They sit among panes
 * that are read at a glance and have to be read the same way.
 */

import Link from "next/link";
import { Empty, Pane } from "@/components/pane";
import type { Mover, Overview } from "@/core/crowler";
import { lastDays, useHabits } from "@/features/habits/use-habits";
import { useFeed } from "@/lib/feed";
import "../nse-habits.css";

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: n < 1000 ? 2 : 0, maximumFractionDigits: n < 1000 ? 2 : 0 });
/** Signed, because colour alone does not say which way to someone who cannot
 *  separate the two. */
const pct = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

function Movers({ title, list }: { title: string; list: Mover[] }) {
  return (
    <div className="nse-col">
      <h4>{title}</h4>
      <ul>
        {list.map((m) => (
          <li key={m.symbol}>
            <b title={m.symbol}>{m.symbol}</b><span>{money(m.close)}</span>
            <i className={m.changePct >= 0 ? "up" : "down"}>{pct(m.changePct)}</i>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NsePane({ n, wide }: { n?: number; wide?: boolean }) {
  const f = useFeed<Overview>("/api/crowler?limit=12", { everyMs: 30 * 60_000 });
  const o = f.data, b = o?.breadth, rows = wide ? 12 : 5;
  return (
    <Pane n={n} title="NSE" live={!!b} status={<Link className="pane-go" href="/crowler">{b ? `${b.total.toLocaleString("en-IN")} CLOSES` : "OPEN"}</Link>}>
      {!o
        ? <Empty reason={f.loading ? "Asking the crawler" : "The crawler could not be read"} />
        : !b
          ? <Empty reason={o.status === "empty" ? "Nothing collected yet" : "The stock crawler isn't running"} action="Set it up" href="/crowler" />
          : (
            <div className={`nse${wide ? " wide" : ""}`}>
              <div className="nse-br" role="img" aria-label={`${b.up} up, ${b.flat} unchanged, ${b.down} down`}>
                <span className="up">{b.up}▲</span>
                <div><i className="up" style={{ flexGrow: b.up }} /><i style={{ flexGrow: b.flat }} /><i className="down" style={{ flexGrow: b.down }} /></div>
                <span className="down">{b.down}▼</span>
              </div>
              {o.mine.length > 0 && <Movers title="Held" list={o.mine.slice(0, 5)} />}
              <div className="nse-two">
                <Movers title="Rose" list={o.gainers.slice(0, rows)} />
                <Movers title="Fell" list={o.losers.slice(0, rows)} />
              </div>
              {wide && (
                <ul className="nse-news">
                  {o.news.slice(0, 13).map((h) => <li key={h.url}><a href={h.url} target="_blank" rel="noreferrer">{h.title}</a><span>{h.source}</span></li>)}
                </ul>
              )}
            </div>
          )}
    </Pane>
  );
}

/** Fourteen days in a rail; half a year, a column a week, across the wall. */
export function HabitsPane({ n, wide }: { n?: number; wide?: boolean }) {
  const { list, loading, tick, error } = useHabits();
  const left = list?.filter((h) => !h.today).length ?? 0;
  const days = lastDays(wide ? 26 * 7 : 14);
  return (
    <Pane n={n} title="Habits" status={<Link className="pane-go" href="/habits">{!list?.length ? "OPEN" : left ? `${left} LEFT` : "DONE"}</Link>}>
      {!list
        ? <Empty reason={loading ? "Counting" : "Habits could not be read"} />
        : !list.length
          ? <Empty reason="No habits yet" action="Add one" href="/habits" />
          : (
            <ul className={`hbp${wide ? " wide" : ""}`}>
              {list.map((h) => (
                <li key={h.id}>
                  <button aria-pressed={h.today} aria-label={`${h.name}, today`} onClick={() => tick(h)}>{h.today ? "×" : ""}</button>
                  <b title={h.name}>{h.name}</b>
                  <div aria-hidden>{days.map((d) => <i key={d} className={h.days.includes(d) ? "on" : ""} />)}</div>
                  <span className={h.atRisk ? "risk" : undefined} title={h.atRisk ? "Ends tonight if today is left" : `Best ${h.best}`}>{h.streak}{h.unit === "day" ? "D" : "W"}</span>
                </li>
              ))}
            </ul>
          )}
      {error && <p className="hbp-err" role="alert">{error}</p>}
    </Pane>
  );
}
