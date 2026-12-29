"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BookmarkPlus, Check, MessageCircle, Search, X } from "lucide-react";
import { Shot } from "@/components/kit";
import { PLATES, plateSrc } from "@/components/plates";
import { frontPage, papers, type Story } from "@/core/news/page";
import { agoSaid } from "@/lib/ago";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import "@/components/page.css";
import "./news.css";

interface Topic { term: string; sources: number; stories: { title: string; link: string; source: string; published: number }[] }
const when = (s: { published: number }) => (s.published ? agoSaid(new Date(s.published).toISOString()) : "");
const post = (url: string, body: object) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);

/** One story, opened beside the rest rather than instead of them. */
function Reader({ story, kept, keep, close }: { story: Story; kept?: string; keep: () => void; close: () => void }) {
  const [sum, setSum] = useState<{ link: string; text: string; ok: boolean } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => {
    let live = true;
    void post("/api/article/summary", { title: story.title, link: story.link }).then((j) => live && setSum({ link: story.link, ok: !!j?.data?.summary, text: j?.data?.summary ?? "No summary came back. The full story is one press away." }));
    return () => { live = false; };
  }, [story]);
  return (
    <dialog className="nw-read" ref={dialog} onClose={close} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }} aria-label={story.title}>
      <article>
        <button className="act icon x" onClick={() => dialog.current?.close()} aria-label="Close"><X aria-hidden /></button>
        {story.image && <Shot src={story.image} from={story.source} className="lit" />}
        <p className="k-note">{[story.source, when(story)].filter(Boolean).join(", ")}</p>
        <h2>{story.title}</h2>
        <p className={sum && !sum.ok ? "k-note" : ""} aria-live="polite">{sum?.link === story.link ? sum.text : <><i className="spin-b" aria-hidden /> Reading it for you</>}</p>
        <footer>
          <a className="act go" href={story.link} target="_blank" rel="noreferrer">Read all of it <ArrowUpRight aria-hidden /></a>
          <button className="act" onClick={keep} disabled={kept === "Kept"}>{kept === "Kept" ? <Check aria-hidden /> : <BookmarkPlus aria-hidden />} {kept ?? "Read later"}</button>
          <Link className="act" href={`/chat?ask=${encodeURIComponent(`What is the background to this? ${story.title}`)}`}><MessageCircle aria-hidden /> Ask about it</Link>
        </footer>
      </article>
    </dialog>
  );
}

export function NewsView() {
  const feed = useFeed<{ items: Story[] }>("/api/feeds?source=all", { everyMs: 10 * 60_000 });
  const hot = useFeed<{ topics: Topic[] }>("/api/hot", { everyMs: 20 * 60_000 }).data?.topics ?? [];
  const [from, setFrom] = useState<string | null>(null), [find, setFind] = useState("");
  const [open, setOpen] = useState<Story | null>(null), [kept, setKept] = useState<Record<string, string>>({});
  const items = useMemo(() => feed.data?.items ?? [], [feed.data]);
  const list = useMemo(() => papers(items), [items]);
  const page = useMemo(() => frontPage(items, { from, find }), [items, from, find]);
  const paper = useFeed<{ gist: string; themes: string[]; mustRead: string; mustReadLink: string } | null>(from ? `/api/feeds/digest?source=${KEYS[from] ?? "ft"}` : null, { everyMs: 60 * 60_000 });
  const digest = from && KEYS[from] ? paper.data : null;

  const keep = async (s: Story) => {
    sound.tick();
    const r = await post("/api/task", { title: `Read: ${s.title}`.slice(0, 200) });
    setKept((k) => ({ ...k, [s.link]: r?.ok ? "Kept" : "Try again" }));
    if (r?.ok) notifyDataChanged("tasks");
  };
  const show = (s: Story) => { sound.tick(); setOpen(s); };
  const meta = (s: Story) => <small>{[s.source, when(s)].filter(Boolean).join(", ")}</small>;
  const lead = page.lead, back = PLATES.newsroom;

  const card = (s: Story) => (
    <article key={s.link} className="k-card">
      <button onClick={() => show(s)}><Shot src={s.image} from={s.source} /><h3>{s.title}</h3></button>
      <footer>{meta(s)}<button className="act icon" onClick={() => void keep(s)} disabled={kept[s.link] === "Kept"} aria-label={kept[s.link] === "Kept" ? "Kept to read later" : `Read later: ${s.title}`} title="Read later">{kept[s.link] === "Kept" ? <Check aria-hidden /> : <BookmarkPlus aria-hidden />}</button></footer>
    </article>
  );

  return (
    <div className="k-page nw">
      <div className="nw-bar">
        <h1 className="nw-h1">News</h1>
        <div className="nw-from" role="group" aria-label="Which paper">
          <button aria-pressed={!from} onClick={() => setFrom(null)}>Everything</button>
          {list.map((p) => <button key={p.name} aria-pressed={from === p.name} onClick={() => setFrom(from === p.name ? null : p.name)}>{p.name}<i>{p.n}</i></button>)}
        </div>
        <label className="nw-find"><Search aria-hidden /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a story" aria-label="Find a story" /></label>
      </div>

      {!items.length || !page.total ? (
        <section className="nw-lead none">
          {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
          <img src={plateSrc("newsroom")} alt={back.alt} style={{ objectPosition: back.at }} />
          <div><h2>{items.length ? "No story says that" : feed.loading ? "Fetching the papers" : "None of the papers answered"}</h2><p>{items.length ? "Try another word, or press Everything." : feed.loading ? "Seven of them, all at once." : "They are asked again every ten minutes, or reload the page."}</p></div>
          <small className="k-credit">{back.credit}</small>
        </section>
      ) : (
        <>
          <div className={`nw-top${lead ? "" : " plain"}`}>
            {lead && (
              <button className="nw-lead" onClick={() => show(lead)}>
                <Shot key={lead.link} src={lead.image} from={lead.source} />
                <div>{meta(lead)}<h2>{lead.title}</h2></div>
              </button>
            )}
            {page.beside.length > 0 && <div className="nw-side">{page.beside.map((s) => <button key={s.link} onClick={() => show(s)}><Shot src={s.image} from={s.source} /><div><h3>{s.title}</h3>{meta(s)}</div></button>)}</div>}
          </div>

          {digest && <section className="k-card nw-dig"><h2>What {from} is leading with</h2><p>{digest.gist}</p>{digest.themes?.length > 0 && <p className="k-note">{digest.themes.join(", ")}</p>}</section>}

          <div className="nw-body">
            <div className="nw-cards">{page.cards.slice(0, 9).map(card)}</div>
            <aside className="k-stack">
              {!from && !find && hot.length > 0 && (
                <section className="k-card"><header className="k-h"><h2>In more than one paper</h2></header>
                  <ol className="nw-hot">{hot.slice(0, 6).map((t) => <li key={t.term}><button onClick={() => { setFind(t.term); window.scrollTo?.(0, 0); }}><b>{t.term}</b><span>{t.sources} papers</span></button></li>)}</ol>
                </section>
              )}
              {page.lines.length > 0 && (
                <section className="k-card"><header className="k-h"><h2>Without a picture</h2><span>{page.lines.length}</span></header>
                  <ul className="nw-lines">{page.lines.map((s) => <li key={s.link}><button onClick={() => show(s)}>{s.title}{meta(s)}</button></li>)}</ul>
                </section>
              )}
            </aside>
          </div>
          {page.cards.length > 9 && <div className="nw-cards more">{page.cards.slice(9).map(card)}</div>}
        </>
      )}
      {open && <Reader key={open.link} story={open} kept={kept[open.link]} keep={() => void keep(open)} close={() => setOpen(null)} />}
    </div>
  );
}

/** The papers a digest can be asked for, by the name they come in under. */
const KEYS: Record<string, string> = { "Financial Times": "ft", Mint: "mint", "Financial Express": "finexpress", CoinDesk: "coindesk", "MIT Tech Review": "mittr", "The Defiant": "defiant", "Economic Times": "et", "ET Top Stories": "ethome" };
