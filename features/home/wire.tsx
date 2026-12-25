"use client";

/** The news, as pictures. */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { ago } from "./bits";

interface Shot { title: string; link: string; source: string; published: string | null; image: string }

export function Wire() {
  const router = useRouter();
  const f = useFeed<{ shots: Shot[] }>("/api/pictures", { everyMs: 15 * 60_000 });
  const [from, setFrom] = useState<string | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [kept, setKept] = useState<Record<string, string>>({});
  const [more, setMore] = useState(false);
  const shots = useMemo(() => (f.data?.shots ?? []).filter((s) => !bad.includes(s.image)), [f.data, bad]);
  const sources = useMemo(() => [...new Set(shots.map((s) => s.source))].slice(0, 10), [shots]);
  const shown = shots.filter((s) => !from || s.source === from).slice(0, more ? 60 : 14);

  const later = async (s: Shot) => {
    sound.tick();
    const r = await fetch("/api/task", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: `Read: ${s.title}`.slice(0, 280) }) }).then((x) => x.json()).catch(() => null);
    setKept((k) => ({ ...k, [s.link]: r?.ok ? "Added to tasks" : "Not saved" }));
    if (r?.ok) notifyDataChanged("tasks");
  };

  return (
    <section className="hw" aria-label="The wire">
      <header>
        <h2>The wire</h2>
        <div className="hw-f">
          <button aria-pressed={!from} onClick={() => setFrom(null)}>Everything</button>
          {sources.map((s) => <button key={s} aria-pressed={from === s} onClick={() => setFrom(from === s ? null : s)}>{s}</button>)}
        </div>
      </header>
      {!shots.length && <p className="hw-none">{f.loading ? "Fetching the papers" : "No pictures came back from the papers. They are asked again every quarter of an hour."}</p>}
      <div className="hw-m">
        {shown.map((s) => (
          <article key={s.link}>
            <a href={s.link} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- dozens of news hosts, none known ahead */}
              <img src={s.image} alt="" loading="lazy" onError={() => setBad((b) => [...b, s.image])} />
              <h3>{s.title}</h3>
            </a>
            <footer>
              <span>{s.source}{s.published ? `, ${ago(s.published)}` : ""}</span>
              {kept[s.link] ? <span role="status">{kept[s.link]}</span> : <button onClick={() => void later(s)}>Read later</button>}
              <button onClick={() => router.push(`/chat?ask=${encodeURIComponent(`What is the background to this? ${s.title}`)}`)}>Ask</button>
            </footer>
          </article>
        ))}
      </div>
      {!more && shots.length > 14 && <button className="hw-more" onClick={() => setMore(true)}>More pictures</button>}
    </section>
  );
}
