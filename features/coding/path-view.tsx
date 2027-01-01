"use client";

import Link from "next/link";
import { Check, RotateCcw } from "lucide-react";
import { Bar, Big } from "@/components/kit";
import { nextOn, PATH, PATH_SIZE, type Solved } from "@/core/code/path";

const HARD = { E: "Easy", M: "Medium", H: "Hard" } as const;
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
export const dueOf = (s: Solved[], now = new Date().toISOString()) => s.filter((x) => x.again <= now).sort((a, b) => a.again.localeCompare(b.again));

/** Every problem worth knowing, in an order where each leans on the last, and the ones that are fading. */
export function PathView({ solved, failed }: { solved: Solved[] | null; failed: boolean }) {
  const by = new Map((solved ?? []).map((s) => [s.slug, s])), got = (slug: string) => by.has(slug) && !by.get(slug)!.shown;
  const have = PATH.reduce((n, p) => n + p.all.filter(([s]) => got(s)).length, 0), due = dueOf(solved ?? []), next = nextOn(new Set([...by.keys()].filter(got)));
  return (
    <>
      <div className="cl-sum">
        <section className="k-card"><h2>Solved on the path</h2><Big v={have} unit={`of ${PATH_SIZE}`} /><Bar of={have / PATH_SIZE} />{failed && <p className="k-err">What you have solved did not load. It is asked for again by itself.</p>}</section>
        <section className="k-card"><h2>Next</h2>{next ? <><b className="cl-next">{next.name}</b><p className="k-note">{next.from}</p><Link className="act go" href={`/code?slug=${next.slug}`}>Solve it</Link></> : <p>That is the whole path.</p>}</section>
        <section className="k-card"><h2>Do again</h2>{due.length ? <ul className="cl-due">{due.slice(0, 5).map((s) => <li key={s.slug}><Link href={`/code?slug=${s.slug}`}><RotateCcw aria-hidden /><span>{s.title}</span><small>{DAY.format(new Date(s.last))}</small></Link></li>)}</ul> : <p className="k-note">Nothing is due. A solved problem comes back after 3 days, then 10, 30 and 90, to be done again from nothing.</p>}</section>
      </div>
      <div className="cl-path">
        {PATH.map((p) => { const n = p.all.filter(([s]) => got(s)).length; return (
          <section key={p.id} className="k-card">
            <header><h2>{p.name}</h2><span className="k-note">{n} of {p.all.length}</span></header>
            <p className="k-note">{p.say}</p><Bar of={n / p.all.length} />
            <ul>{p.all.map(([slug, name, hard]) => <li key={slug}><Link href={`/code?slug=${slug}`} className={got(slug) ? "got" : ""}><i>{got(slug) && <Check aria-label="Solved" />}</i><span>{name}</span><small>{by.get(slug)?.shown ? "was shown" : HARD[hard]}</small></Link></li>)}</ul>
          </section>
        ); })}
      </div>
    </>
  );
}
