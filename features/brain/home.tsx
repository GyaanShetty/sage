"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, CalendarDays, FileText, LayoutDashboard } from "lucide-react";
import { Lines } from "@/components/skeleton";
import { webOf, type Entry } from "@/core/brain";
import { agoSaid } from "@/lib/ago";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { tell } from "./use-brain";
import { WebView } from "./web";
import "./brain.css";

const ICON = { note: FileText, day: CalendarDays, board: LayoutDashboard } as const;

/** The second brain on Home: the web of it, a place to put a thought, and where he left off. */
export function BrainHome() {
  const box = useRef<HTMLElement>(null), [near, setNear] = useState(false), router = useRouter();
  const f = useFeed<Entry[]>(near ? "/api/brain?brief=1" : null, { everyMs: 10 * 60_000, scopes: ["notes", "boards"] }), all = f.data;
  const [text, setText] = useState(""), [said, setSaid] = useState<{ ok: boolean; text: string; id?: string } | null>(null), [busy, setBusy] = useState(false);
  const web = useMemo(() => webOf(all ?? []), [all]);
  useEffect(() => { const el = box.current; if (!el) return; const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "500px" }); io.observe(el); return () => io.disconnect(); }, []);

  const keep = async (as: "today" | "add") => {
    const t = text.trim(); if (!t || busy) return;
    setBusy(true); setSaid(null);
    const [first, ...rest] = t.split("\n"), r = await tell<{ id: string; title: string }>(as === "today" ? { op: "today", md: t } : { op: "add", title: first.slice(0, 80), md: rest.join("\n").trim() || (first.length > 80 ? first : "") });
    setBusy(false);
    if (r.ok) { setText(""); sound.tick(); setSaid({ ok: true, text: as === "today" ? "Written into today" : "Kept as a note", id: r.data!.id }); notifyDataChanged("notes"); } else setSaid({ ok: false, text: r.error ?? "Not saved. Try again." });
  };
  const last = [...(all ?? [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at)).slice(0, 5);
  return (
    <section className="k-card bn-home" ref={box} aria-label="Second brain">
      <div className="bn-map">
        <h2>Second brain{all && <small>{all.filter((e) => e.what !== "board").length} notes, {all.filter((e) => e.what === "board").length} boards, {web.ties.length} links</small>}</h2>
        {all ? web.dots.length ? <WebView quiet web={web} label={`${web.dots.length} things joined by ${web.ties.length} lines`} onOpen={(d) => router.push(d.what === "board" ? `/board/${d.id}` : d.what === "tag" || d.what === "missing" ? "/board" : `/board?n=${d.id}`)} /> : <p className="bn-empty k-note">Write the first one on the right. Name another note with [[double brackets]] and the two are joined here.</p> : <div className="bn-empty">{f.failed ? <p className="k-note">Your notes could not be read. They are asked for again by themselves.</p> : <Lines n={3} label="Opening your notes" />}</div>}
      </div>
      <div className="bn-hside">
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void keep("today"); }}>
          <textarea className="fld" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void keep("today"); } }} placeholder="What is on your mind? [[Links]] and #tags work here" aria-label="A thought" maxLength={20_000} />
          <div><button className="act go" disabled={!text.trim() || busy}>Into today</button><button type="button" className="act" disabled={!text.trim() || busy} onClick={() => void keep("add")}>As a note</button>{said && <span role="status" className={said.ok ? "k-note" : "k-err"}>{said.id ? <Link href={`/board?n=${said.id}`}>{said.text}</Link> : said.text}</span>}</div>
        </form>
        {last.length > 0 && <ul>{last.map((e) => { const I = ICON[e.what]; return <li key={e.id}><Link href={e.what === "board" ? `/board/${e.id}` : `/board?n=${e.id}`}><I aria-hidden /><span>{e.title}</span><small>{e.pinned ? "pinned" : agoSaid(e.at)}</small></Link></li>; })}</ul>}
        <div className="bn-goes"><Link className="act" href="/board">Open it <ArrowUpRight aria-hidden /></Link><Link className="act" href="/board?today=1">Today&rsquo;s page</Link><Link className="act" href="/board?v=boards">Boards</Link></div>
      </div>
    </section>
  );
}
