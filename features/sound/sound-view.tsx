"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AudioWaveform, CloudLightning, CloudRain, Disc3, Droplets, Fan, Flame, Moon, Pause, Piano, Play, SlidersHorizontal, Sparkles, TrainFront, Trash2, Volume2, Waves, Wind, type LucideIcon } from "lucide-react";
import { BANDS, LAYERS, layer, NAMES, READY, sayMix, shadeName, SHADES, tidyKept, type Kept, type Layer, type LayerId, type Mix } from "@/core/sound";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { sayLeft } from "@/features/focus/use-focus";
import { Music } from "./music";
import { Spectrum } from "./spectrum";
import { useSound } from "./use-sound";
import "@/components/kit.css";
import "@/components/page.css";
import "./sound.css";

const ICONS: Record<LayerId, LucideIcon> = { noise: AudioWaveform, rain: CloudRain, thunder: CloudLightning, sea: Waves, wind: Wind, stream: Droplets, fire: Flame, night: Moon, fan: Fan, train: TrainFront, vinyl: Disc3, pad: Piano };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const TUNE: [Exclude<keyof Layer, "level">, string, string, string][] = [["tone", "Tone", "muffled", "open"], ["pace", "Pace", "slow, deep", "quick"], ["drift", "Swell", "steady", "comes and goes"], ["side", "Place", "left", "right"]];
const sayTune = (k: string, v: number) => k === "side" ? (Math.abs(v - 0.5) < 0.04 ? "middle" : v < 0.5 ? `${pct(1 - v * 2)} left` : `${pct(v * 2 - 1)} right`) : pct(v);

/** A slider with its figure said in words, for the eye and for a screen reader. */
export function Slide({ label, v, set, min = 0, max = 1, step = 0.01, say = pct, ends, bare }: { label: string; v: number; set: (n: number) => void; min?: number; max?: number; step?: number; say?: (n: number) => string; ends?: [string, string]; bare?: boolean }) {
  return (
    <label className="snd-slide">
      <span className={bare ? "sr-only" : ""}>{label}{!bare && <em>{say(v)}</em>}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} aria-valuetext={say(v)} style={{ "--at": `${((v - min) / (max - min)) * 100}%` } as React.CSSProperties} />
      {ends && <small aria-hidden><i>{ends[0]}</i><i>{ends[1]}</i></small>}
    </label>
  );
}

function Strip({ id }: { id: LayerId }) {
  const l = useSound((s) => s.mix.layers[id]), shade = useSound((s) => s.mix.shade), [open, setOpen] = useState(false), Icon = ICONS[id];
  const put = (m: Partial<Layer> | null) => { const { mix, set } = useSound.getState(), layers = { ...mix.layers }; if (m) layers[id] = { ...(layers[id] ?? layer()), ...m }; else delete layers[id]; set({ layers }); };
  // Switching the first one on is asking to hear it.
  const flip = () => { sound.latch(!l); put(l ? null : {}); const s = useSound.getState(); if (!l && !s.on) void s.play(); };
  return (
    <section className={`snd-strip ${l ? "on" : ""}`} aria-label={NAMES[id]}>
      <button className="snd-on" aria-pressed={!!l} onClick={flip}><Icon aria-hidden /><b>{NAMES[id]}</b>{id === "noise" && <em>{shadeName(shade)}</em>}</button>
      {l && <button className="snd-tune" aria-expanded={open} aria-label={`Tune ${NAMES[id].toLowerCase()}`} title="Tone, pace, swell and place" onClick={() => setOpen(!open)}><SlidersHorizontal aria-hidden /></button>}
      {l && <Slide bare label={`How loud the ${NAMES[id].toLowerCase()} is`} v={l.level} set={(level) => put({ level })} />}
      {l && open && <div className="snd-more">{TUNE.map(([k, label, a, b]) => <Slide key={k} label={label} v={l[k]} set={(v) => put({ [k]: v })} say={(v) => sayTune(k, v)} ends={[a, b]} />)}</div>}
    </section>
  );
}

function Sleep() {
  const sleep = useSound((s) => s.sleep), [now, setNow] = useState(0), { sleepIn } = useSound.getState();
  useEffect(() => { if (!sleep) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [sleep]);
  return (
    <div className="snd-sleep">
      <h3>Stop by itself</h3>
      {sleep ? <p><b role="timer">{sayLeft(sleep.ends - (now || Date.now()))}</b><button className="act" onClick={() => sleepIn(null)}>Keep playing</button></p>
        : <div className="pick" role="group" aria-label="Stop after">{[15, 30, 60, 90].map((n) => <button key={n} onClick={() => { sound.tick(); sleepIn(n); }}>{n} min</button>)}</div>}
      <p className="k-note">Everything sinks to nothing over the last 40 seconds, your music as well.</p>
    </div>
  );
}

function Mixes({ kept, save }: { kept: Kept; save: (k: Kept) => Promise<boolean> }) {
  const mix = useSound((s) => s.mix), { play, set } = useSound.getState();
  const [ask, setAsk] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null), [name, setName] = useState<string | null>(null);
  const pick = (m: Mix) => { sound.tick(); setSaid(null); void play(structuredClone(m)); };
  const describe = async (e: FormEvent) => {
    e.preventDefault(); if (!ask.trim() || busy) return; setBusy(true); setSaid(null);
    const j = await fetch("/api/sound", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ask }) }).then((r) => r.json()).catch(() => null) as { ok?: boolean; error?: string; data?: { mix: Mix; by: string } } | null;
    setBusy(false);
    if (!j?.ok || !j.data) { setSaid(j?.error ?? "No answer. Check the connection."); return; }
    await play(j.data.mix); setSaid(`${j.data.mix.name}: ${sayMix(j.data.mix)}.${j.data.by === "rules" ? " Matched by the words in it, without AI." : ""}`);
  };
  const keep = async (e: FormEvent) => {
    e.preventDefault(); const n = (name ?? "").trim(); if (!n) return;
    const m = { ...mix, name: n }; if (await save({ ...kept, mixes: [m, ...kept.mixes.filter((x) => x.name.toLowerCase() !== n.toLowerCase())] })) { set({ name: n }); setName(null); setSaid(`${n} is kept.`); } else setSaid("Not kept. Try again.");
  };
  return (
    <section className="k-card snd-mixes">
      <form className="snd-ask" onSubmit={describe}>
        <Sparkles aria-hidden /><input value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={300} aria-label="Describe a sound" placeholder="A cabin in the hills, rain on the roof, a storm far off" autoComplete="off" /><button className="act go" disabled={!ask.trim() || busy}>{busy ? "Mixing" : "Make it"}</button>
      </form>
      {said && <p className="k-note" role="status">{said}</p>}
      <div className="snd-chips" role="group" aria-label="Mixes">
        {READY.map((m) => <button key={m.name} className={mix.name === m.name ? "on" : ""} aria-pressed={mix.name === m.name} onClick={() => pick(m)}>{m.name}</button>)}
        {kept.mixes.map((m) => (
          <span key={m.name} className={mix.name === m.name ? "on" : ""}><button aria-pressed={mix.name === m.name} onClick={() => pick(m)}>{m.name}</button><button aria-label={`Remove ${m.name}`} onClick={() => void save({ ...kept, mixes: kept.mixes.filter((x) => x !== m) })}><Trash2 aria-hidden /></button></span>
        ))}
        {name === null ? <button className="snd-keep" onClick={() => setName(READY.some((m) => m.name === mix.name) ? "" : mix.name)}>Keep this one</button>
          : <form onSubmit={keep}><input className="fld" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setName(null); }} maxLength={40} placeholder="Name it" aria-label="Name for this mix" /><button className="act go" disabled={!name.trim()}>Keep</button></form>}
      </div>
    </section>
  );
}

export function SoundView() {
  const { mix, on, volume, withFocus, said } = useSound(), { flip, set, setVolume, setWithFocus, open } = useSound.getState();
  const feed = useFeed<Kept>("/api/sound", { scopes: ["sound"], everyMs: 10 * 60_000 }), kept = tidyKept(feed.data);
  const latest = useRef<Kept | null>(null); latest.current = feed.data ? kept : null;
  useEffect(() => { void open(); }, [open]);
  const save = async (k: Kept) => {
    // Never write a list that was not read first: it would wipe what is there.
    if (!latest.current) return false;
    const j = await fetch("/api/sound", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(k) }).then((r) => r.json()).catch(() => null);
    if (j?.ok) notifyDataChanged("sound"); return !!j?.ok;
  };
  return (
    <div className="k-page snd">
      <section className={`k-card snd-top ${on ? "live" : ""}`}>
        <Spectrum />
        <div className="snd-say"><h1>{mix.name}</h1><p>{sayMix(mix)}</p></div>
        <div className="snd-go">
          <button className="snd-play" onClick={flip} aria-label={on ? "Pause the sound" : "Play the sound"}>{on ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
          <span><Volume2 aria-hidden /><Slide bare label="Volume of the sound" v={volume} set={setVolume} /></span>
        </div>
        <div className="snd-shade">
          <Slide bare label="Shade of the noise, light to dark" v={mix.shade} set={(shade) => set({ shade })} say={shadeName} step={0.005} />
          <div>{SHADES.map(([v, n]) => <button key={n} aria-pressed={shadeName(mix.shade) === n} onClick={() => set({ shade: v })}>{n}</button>)}</div>
        </div>
      </section>
      {said && <p className="k-err" role="alert">{said}</p>}
      <Mixes kept={kept} save={save} />
      <div className="snd-strips">{LAYERS.map((id) => <Strip key={id} id={id} />)}</div>
      <div className="k-grid snd-two">
        <section className="k-card snd-eq">
          <div className="k-h"><h2>Tone</h2>{(mix.eq.some((v) => v) || mix.width !== 0.8) && <button className="act" onClick={() => set({ eq: [0, 0, 0, 0, 0], width: 0.8 })}>Flat again</button>}</div>
          {BANDS.map(([n], i) => <Slide key={n} label={n} v={mix.eq[i]} min={-12} max={12} step={0.5} say={(v) => `${v > 0 ? "+" : ""}${v} dB`} set={(v) => set({ eq: mix.eq.map((x, k) => (k === i ? v : x)) })} />)}
          <Slide label="Width" v={mix.width} set={(width) => set({ width })} say={(v) => (v < 0.05 ? "one point" : pct(v))} />
        </section>
        <section className="k-card">
          <div className="k-h"><h2>When it plays</h2></div>
          <Sleep />
          <label className="snd-tick"><input type="checkbox" checked={withFocus} onChange={(e) => setWithFocus(e.target.checked)} /><span><b>Play with the focus timer</b><small>Starts when a focus session starts and fades out when it ends.</small></span></label>
          <p className="k-note">Say it anywhere: “play brown noise”, “play rain and distant thunder”, “sound off in 30”.</p>
        </section>
      </div>
      <Music kept={kept} save={save} />
    </div>
  );
}
