"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Music2, Pause, Play, Plus, Radio, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Star, Trash2, Volume2, X } from "lucide-react";
import { readTube, type Kept, type Station } from "@/core/sound";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { Slide } from "./sound-view";
import { useSound, type Again } from "./use-sound";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const TABS = [["songs", "Your files"], ["radio", "Radio"], ["tube", "YouTube"], ["spotify", "Spotify"]] as const;
type Tab = (typeof TABS)[number][0];
interface Side { kept: Kept; save: (k: Kept) => Promise<boolean> }

function Player() {
  const { now, going, busy, at, long, cover, loud, again, mixed, songs, said } = useSound(), s = useSound.getState();
  if (!now) return said ? <p className="k-err" role="alert">{said}</p> : null;
  const song = now.kind === "song" ? songs?.find((x) => x.id === now.id) : null;
  const [title, by] = now.kind === "song" ? [song?.title ?? "Song", song?.artist || song?.album || ""] : now.kind === "radio" ? [now.station.name, now.station.from] : [now.tube.name, "YouTube"];
  const next: Record<Again, Again> = { off: "all", all: "one", one: "off" }, says: Record<Again, string> = { off: "Stops at the end", all: "Goes round", one: "Repeats this one" };
  return (
    <div className="snd-player">
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture out of the file itself */}
      <span className="snd-cover">{cover ? <img src={cover} alt="" /> : now.kind === "radio" ? <Radio aria-hidden /> : <Music2 aria-hidden />}</span>
      <div className="snd-what"><b>{title}</b><span>{busy && !said ? "Loading" : by}</span></div>
      <div className="snd-keys">
        {song && <button aria-pressed={mixed} aria-label="Shuffle" title="Shuffle" onClick={() => s.setMixed(!mixed)}><Shuffle aria-hidden /></button>}
        {song && <button aria-label="Previous song" onClick={() => s.skip(-1)}><SkipBack aria-hidden /></button>}
        <button className="snd-pp" aria-label={going ? "Pause" : "Play"} onClick={() => s.toggle()}>{going ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
        {song && <button aria-label="Next song" onClick={() => s.skip(1)}><SkipForward aria-hidden /></button>}
        {song && <button aria-pressed={again !== "off"} aria-label={says[again]} title={says[again]} onClick={() => s.setAgain(next[again])}>{again === "one" ? <Repeat1 aria-hidden /> : <Repeat aria-hidden />}</button>}
      </div>
      <span className="snd-vol"><Volume2 aria-hidden /><Slide bare label="Volume of the music" v={loud} set={s.setLoud} /></span>
      <button className="snd-x" aria-label="Close the player" onClick={() => s.close()}><X aria-hidden /></button>
      {song && long > 0 && <div className="snd-seek"><i>{clock(at)}</i><Slide bare label="Where in the song" v={Math.min(at, long)} max={long} step={0.1} say={(v) => `${clock(v)} of ${clock(long)}`} set={s.seek} /><i>{clock(long)}</i></div>}
      {said && <p className="k-err" role="alert">{said}</p>}
    </div>
  );
}

function Songs() {
  const { songs, now, going } = useSound(), s = useSound.getState(), pick = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), [why, setWhy] = useState<string | null>(null), [q, setQ] = useState("");
  const add = async (f: FileList | null) => { if (f?.length) setWhy(await s.add([...f])); if (pick.current) pick.current.value = ""; };
  const list = (songs ?? []).filter((x) => !q || `${x.title} ${x.artist} ${x.album}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className={`snd-drop ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}>
      <div className="snd-row"><button className="act go" onClick={() => pick.current?.click()}><Plus aria-hidden /> Add songs</button>
        {(songs?.length ?? 0) > 8 && <input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a song" aria-label="Find a song" />}
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav" multiple hidden onChange={(e) => void add(e.target.files)} />
        <p className="k-note">Kept in this browser and never uploaded. You can drop files here too.</p></div>
      {why && <p className="k-err" role="alert">{why}</p>}
      {songs === null ? <p className="k-note">Looking for your songs</p> : !songs.length ? <p className="k-note">No songs yet.</p> : (
        <ol className="snd-list">{list.map((x) => { const me = now?.kind === "song" && now.id === x.id; return (
          <li key={x.id} className={me ? "on" : ""}><button onClick={() => { sound.tick(); if (me) s.toggle(); else void s.song(x.id); }} aria-label={`${me && going ? "Pause" : "Play"} ${x.title}`}>{me && going ? <Pause aria-hidden /> : <Play aria-hidden />}<b>{x.title}</b><span>{x.artist}</span></button><button aria-label={`Remove ${x.title}`} onClick={() => void s.drop(x.id)}><Trash2 aria-hidden /></button></li>
        ); })}</ol>
      )}
    </div>
  );
}

const TAGS = ["ambient", "lofi", "jazz", "classical", "bollywood", "electronic", "piano", "news"];
function Air({ kept, save }: Side) {
  const [q, setQ] = useState(""), [ask, setAsk] = useState<string | null>(null), now = useSound((s) => s.now), going = useSound((s) => s.going), s = useSound.getState();
  const f = useFeed<Station[]>(ask), found = ask ? f.data : kept.stations;
  const row = (x: Station) => {
    const me = now?.kind === "radio" && now.station.id === x.id, mine = kept.stations.some((k) => k.id === x.id);
    return <li key={x.id} className={me ? "on" : ""}><button onClick={() => { sound.tick(); if (me) s.toggle(); else s.radio(x); }} aria-label={`${me && going ? "Pause" : "Play"} ${x.name}`}>{me && going ? <Pause aria-hidden /> : <Play aria-hidden />}<b>{x.name}</b><span>{[x.from, x.tags[0]].filter(Boolean).join(", ")}</span></button><button aria-pressed={mine} aria-label={mine ? `Forget ${x.name}` : `Keep ${x.name}`} onClick={() => void save({ ...kept, stations: mine ? kept.stations.filter((k) => k.id !== x.id) : [x, ...kept.stations] })}><Star aria-hidden /></button></li>;
  };
  return (
    <>
      <div className="snd-row">
        <form className="snd-find" onSubmit={(e) => { e.preventDefault(); if (q.trim()) setAsk(`/api/sound?q=${encodeURIComponent(q.trim())}`); }}><input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a station by name" aria-label="Find a station by name" maxLength={60} /><button className="act" disabled={!q.trim()}><Search aria-hidden /> Find</button></form>
        <div className="snd-chips" role="group" aria-label="Kinds of station"><button className={!ask ? "on" : ""} aria-pressed={!ask} onClick={() => setAsk(null)}>Kept</button>{TAGS.map((t) => { const u = `/api/sound?tag=${t}`; return <button key={t} className={ask === u ? "on" : ""} aria-pressed={ask === u} onClick={() => setAsk(u)}>{t}</button>; })}</div>
      </div>
      {ask && f.loading && !f.data ? <p className="k-note">Asking for stations</p> : ask && f.failed && !f.data ? <p className="k-err" role="alert">The station list didn&apos;t answer. Try again in a minute.</p>
        : found?.length ? <ol className="snd-list">{found.map(row)}</ol> : <p className="k-note">{ask ? "No station by that name that a browser can play." : "Nothing kept yet. Choose a kind, listen, and star the good ones."}</p>}
      <p className="k-note">Stations come from Radio-Browser, a public list kept by volunteers. The tone controls can&apos;t reach them.</p>
    </>
  );
}

function Tubes({ kept, save }: Side) {
  const [link, setLink] = useState(""), [name, setName] = useState(""), [bad, setBad] = useState<string | null>(null), now = useSound((s) => s.now), s = useSound.getState();
  const add = async (e: FormEvent) => { e.preventDefault(); const t = readTube(link); if (!t) { setBad("That isn't a YouTube address."); return; } const tube = { ...t, name: name.trim() || (t.list ? "YouTube playlist" : "YouTube video") }; setBad(null); s.tube(tube); if (await save({ ...kept, tubes: [tube, ...kept.tubes.filter((x) => (x.list ?? x.id) !== (tube.list ?? tube.id))] })) { setLink(""); setName(""); } else setBad("Playing, but not kept."); };
  return (
    <>
      <form className="snd-row snd-link" onSubmit={add}><input className="fld" value={link} onChange={(e) => { setLink(e.target.value); setBad(null); }} placeholder="Paste a video or playlist address" aria-label="YouTube address" /><input className="fld" value={name} onChange={(e) => setName(e.target.value)} placeholder="Call it" aria-label="What to call it" maxLength={100} /><button className="act go" disabled={!link.trim()}><Play aria-hidden /> Play and keep</button></form>
      {bad && <p className="k-err" role="alert">{bad}</p>}
      {kept.tubes.length ? <ol className="snd-list">{kept.tubes.map((t) => { const k = t.list ?? t.id, me = now?.kind === "tube" && (now.tube.list ?? now.tube.id) === k; return <li key={k} className={me ? "on" : ""}><button onClick={() => { sound.tick(); s.tube(t); }}><Play aria-hidden /><b>{t.name}</b><span>{t.list ? "playlist" : "video"}</span></button><button aria-label={`Remove ${t.name}`} onClick={() => void save({ ...kept, tubes: kept.tubes.filter((x) => x !== t) })}><Trash2 aria-hidden /></button></li>; })}</ol> : <p className="k-note">Nothing kept yet. It plays in a small window that stays with you from page to page.</p>}
    </>
  );
}

function Spotify() {
  const f = useFeed<{ playing: boolean; track: string; artist: string; art: string | null }>("/api/spotify", { everyMs: 10_000 }), [q, setQ] = useState(""), [said, setSaid] = useState<string | null>(null), [flip, setFlip] = useState<boolean | null>(null);
  useEffect(() => setFlip(null), [f.at]);
  const act = async (body: object) => { sound.tick(); setSaid(null); const j = await fetch("/api/spotify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null); if (!j?.ok) { setFlip(null); setSaid("Spotify didn't do that. It needs Premium, and the app open on a device."); } return !!j?.ok; };
  if (!f.data) return <p className="k-note">{f.loading ? "Asking Spotify" : <>Spotify isn&apos;t connected. <Link href="/settings">Connect it in Settings</Link></>}</p>;
  const d = f.data, on = flip ?? d.playing;
  return (
    <>
      <div className="snd-player">
        {/* eslint-disable-next-line @next/next/no-img-element -- album art from Spotify's CDN */}
        <span className="snd-cover">{d.art ? <img src={d.art} alt="" /> : <Music2 aria-hidden />}</span><div className="snd-what"><b>{d.track || "Nothing playing"}</b><span>{d.artist}</span></div>
        <div className="snd-keys"><button aria-label="Previous" onClick={() => void act({ action: "previous" })}><SkipBack aria-hidden /></button><button className="snd-pp" aria-label={on ? "Pause" : "Play"} onClick={() => { setFlip(!on); void act({ action: on ? "pause" : "play" }); }}>{on ? <Pause aria-hidden /> : <Play aria-hidden />}</button><button aria-label="Next" onClick={() => void act({ action: "next" })}><SkipForward aria-hidden /></button></div>
      </div>
      <form className="snd-find" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void act({ action: "playSearch", query: q.trim() }).then((ok) => { if (ok) setSaid(`Playing the first match for “${q.trim()}”.`); }); }}><input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A playlist or a song" aria-label="Play on Spotify" maxLength={120} /><button className="act" disabled={!q.trim()}><Play aria-hidden /> Play it</button></form>
      {said && <p className="k-note" role="status">{said}</p>}
    </>
  );
}

export function Music(p: Side) {
  const [tab, setTab] = useState<Tab>("songs");
  return (
    <section className="k-card snd-music">
      <div className="k-h"><h2>Music</h2><div className="pick" role="group" aria-label="Where from">{TABS.map(([id, n]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{n}</button>)}</div></div>
      <Player />
      {tab === "songs" ? <Songs /> : tab === "radio" ? <Air {...p} /> : tab === "tube" ? <Tubes {...p} /> : <Spotify />}
    </section>
  );
}
