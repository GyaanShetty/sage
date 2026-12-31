"use client";

import { create } from "zustand";
import { READY, tidyMix, type Mix, type Station, type Tube } from "@/core/sound";
import { deal, step } from "@/core/sound/tags";
import { desk } from "./engine";
import { addSongs, dropSong, listSongs, readSong, type Song } from "./songs";

/**
 * What is playing, for the whole app: the mix, and the music over it.
 *
 * Nothing here starts by itself. A reload remembers the mix and stays quiet
 * until it is pressed.
 */
export type Now = { kind: "song"; id: string } | { kind: "radio"; station: Station } | { kind: "tube"; tube: Tube };
export type Again = "off" | "all" | "one";
interface Sleep { ends: number; mins: number }
interface State {
  mix: Mix; on: boolean; volume: number; withFocus: boolean; sleep: Sleep | null; said: string;
  songs: Song[] | null; now: Now | null; going: boolean; busy: boolean; at: number; long: number; cover: string | null; loud: number; again: Again; mixed: boolean; order: string[]; tubeSays: string;
  /** From a press: it may be the first sound this page makes. */
  play: (m?: Mix) => Promise<void>; stop: (secs?: number) => void; flip: () => void;
  set: (m: Partial<Mix>) => void; setVolume: (v: number) => void; setWithFocus: (on: boolean) => void;
  sleepIn: (mins: number | null) => void; night: () => void;
  open: () => Promise<void>; add: (f: File[]) => Promise<string | null>; drop: (id: string) => Promise<void>;
  song: (id: string) => Promise<void>; radio: (s: Station) => void; tube: (t: Tube) => void;
  toggle: () => void; skip: (by: 1 | -1) => void; seek: (s: number) => void; setLoud: (v: number) => void; setAgain: (a: Again) => void; setMixed: (m: boolean) => void; close: () => void;
}

const KEY = "sage-mix";
interface Held { mix?: unknown; volume?: number; withFocus?: boolean; loud?: number; again?: Again; mixed?: boolean }
const held = (): Held => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Held; } catch { return {}; } };
let due = 0;
const hold = () => { clearTimeout(due); due = window.setTimeout(() => { const { mix, volume, withFocus, loud, again, mixed } = useSound.getState(); try { localStorage.setItem(KEY, JSON.stringify({ mix, volume, withFocus, loud, again, mixed })); } catch { /* a private window */ } }, 300); };

/** Songs and stations have a player each: a station can't be put through the tone controls, and trying silences it. */
let song: HTMLAudioElement | null = null, air: HTMLAudioElement | null = null, url: string | null = null, art: string | null = null;
const wire = (el: HTMLAudioElement, mine: () => boolean) => {
  const { setState: set } = useSound;
  el.preload = "auto";
  el.addEventListener("playing", () => { if (mine()) set({ going: true, busy: false, said: "" }); });
  el.addEventListener("pause", () => { if (mine()) set({ going: false }); });
  el.addEventListener("waiting", () => { if (mine()) set({ busy: true }); });
  el.addEventListener("error", () => { if (mine() && el.getAttribute("src")) set({ going: false, busy: false, said: el === air ? "That station isn't answering. Try another." : "This browser can't play that file." }); });
  return el;
};
const songEl = () => {
  if (song) return song;
  song = wire(new Audio(), () => useSound.getState().now?.kind === "song");
  song.addEventListener("timeupdate", () => useSound.setState({ at: song!.currentTime }));
  song.addEventListener("durationchange", () => useSound.setState({ long: Number.isFinite(song!.duration) ? song!.duration : 0 }));
  song.addEventListener("ended", () => { const s = useSound.getState(); if (s.again === "one") { song!.currentTime = 0; void song!.play(); } else s.skip(1); });
  // On a phone a song has to stay outside the desk, or it stops when the screen locks.
  if (matchMedia("(pointer: fine)").matches) desk.route(song);
  return song;
};
const airEl = () => (air ??= wire(new Audio(), () => useSound.getState().now?.kind === "radio"));
const quiet = (but?: HTMLAudioElement | null) => { for (const el of [song, air]) if (el && el !== but) { el.pause(); if (el === air) el.removeAttribute("src"); } if (but !== song) desk.hold(false); };

/** The video's own window, spoken to in the messages YouTube listens for. */
export const frame: { el: HTMLIFrameElement | null } = { el: null };
const tell = (func: string, args: unknown[] = []) => frame.el?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube-nocookie.com");

const card = (title: string, artist: string, src?: string | null) => {
  const m = navigator.mediaSession; if (!m || typeof MediaMetadata === "undefined") return;
  m.metadata = new MediaMetadata({ title, artist, artwork: [{ src: src ?? "/icon-512-v5.png", sizes: "512x512" }] });
  const s = () => useSound.getState();
  for (const [k, f] of [["play", () => s().toggle()], ["pause", () => s().toggle()], ["nexttrack", s().now?.kind === "song" ? () => s().skip(1) : null], ["previoustrack", s().now?.kind === "song" ? () => s().skip(-1) : null]] as const) try { m.setActionHandler(k, f); } catch { /* not every browser has every key */ }
};

export const useSound = create<State>((set, get) => ({
  mix: structuredClone(READY[2]), on: false, volume: 0.7, withFocus: false, sleep: null, said: "",
  songs: null, now: null, going: false, busy: false, at: 0, long: 0, cover: null, loud: 0.8, again: "all", mixed: false, order: [], tubeSays: "",

  play: async (m) => {
    const mix = m ? tidyMix(m) : get().mix; set({ mix, on: true, said: "" }); desk.volume(get().volume); hold();
    if (!(await desk.play(mix))) set({ on: false, said: "The browser wants a press before it will play anything. Press play again." });
  },
  stop: (secs) => { desk.stop(secs); set({ on: false }); },
  flip: () => { if (get().on) get().stop(); else void get().play(); },
  set: (m) => { const mix = { ...get().mix, ...m }; set({ mix }); desk.set(mix); hold(); },
  setVolume: (volume) => { set({ volume }); desk.volume(volume); hold(); },
  setWithFocus: (withFocus) => { set({ withFocus }); hold(); },
  sleepIn: (mins) => { if (get().sleep) { desk.rise(); const v = get().loud; if (song) song.volume = v; if (air) air.volume = v; } set({ sleep: mins ? { ends: Date.now() + mins * 60_000, mins } : null }); },
  /** The timer has run out: everything stops, his music as well. */
  night: () => {
    const { now } = get(); set({ sleep: null }); get().stop(0.4);
    if (now?.kind === "tube") tell("pauseVideo"); quiet(); set({ going: false });
    void fetch("/api/spotify").then((r) => r.json()).then((j) => { if (j?.data?.playing) return fetch("/api/spotify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "pause" }) }); }).catch(() => {});
    const v = get().loud; if (song) song.volume = v; if (air) air.volume = v;
  },

  open: async () => { if (get().songs) return; try { set({ songs: await listSongs() }); } catch { set({ songs: [], said: "This browser won't keep songs. A private window doesn't." }); } },
  add: async (f) => {
    await get().open(); const why = await addSongs(f, (s) => set({ songs: [...(get().songs ?? []), s] }));
    const all = (get().songs ?? []).map((s) => s.id); set({ order: get().mixed ? [...get().order, ...all.filter((i) => !get().order.includes(i))] : all }); return why;
  },
  drop: async (id) => { const n = get().now; if (n?.kind === "song" && n.id === id) get().close(); await dropSong(id).catch(() => {}); set({ songs: (get().songs ?? []).filter((s) => s.id !== id), order: get().order.filter((i) => i !== id) }); },

  song: async (id) => {
    const el = songEl(); quiet(el); desk.hold(true);
    set({ now: { kind: "song", id }, busy: true, at: 0, long: 0, said: "", ...(get().order.includes(id) ? {} : { order: get().mixed ? deal((get().songs ?? []).map((s) => s.id), id) : (get().songs ?? []).map((s) => s.id) }) });
    const row = await readSong(id).catch(() => undefined), n = get().now;
    if (n?.kind !== "song" || n.id !== id) return;
    if (!row) { set({ busy: false, going: false, said: "That song is no longer in this browser." }); return; }
    if (url) URL.revokeObjectURL(url); if (art) URL.revokeObjectURL(art);
    url = URL.createObjectURL(row.file); art = row.cover ? URL.createObjectURL(row.cover) : null;
    set({ cover: art }); el.src = url; el.volume = get().loud; card(row.title, row.artist, art);
    await el.play().catch(() => set({ busy: false, going: false }));
  },
  radio: (station) => {
    const el = airEl(); quiet(el); set({ now: { kind: "radio", station }, busy: true, going: false, at: 0, long: 0, cover: null, said: "" });
    el.src = station.url; el.volume = get().loud; card(station.name, station.from); void el.play().catch(() => {});
  },
  tube: (tube) => { quiet(); set({ now: { kind: "tube", tube }, going: true, busy: false, cover: null, said: "" }); },
  toggle: () => {
    const { now, going } = get(); if (!now) return;
    if (now.kind === "tube") { tell(going ? "pauseVideo" : "playVideo"); set({ going: !going }); return; }
    if (now.kind === "radio") { if (going) air?.pause(); else get().radio(now.station); return; }
    if (!song?.getAttribute("src")) { void get().song(now.id); return; }
    if (going) { song.pause(); desk.hold(false); } else { desk.hold(true); void song.play().catch(() => {}); }
  },
  skip: (by) => {
    const { now, order, again, at } = get(); if (now?.kind !== "song") return;
    if (by === -1 && at > 4) { get().seek(0); return; }
    const next = step(order, now.id, by, again !== "off"); if (next) void get().song(next); else { song?.pause(); desk.hold(false); set({ going: false }); }
  },
  seek: (s) => { if (song && get().now?.kind === "song") { song.currentTime = s; set({ at: s }); } },
  setLoud: (loud) => { set({ loud }); if (song) song.volume = loud; if (air) air.volume = loud; tell("setVolume", [Math.round(loud * 100)]); hold(); },
  setAgain: (again) => { set({ again }); hold(); },
  setMixed: (mixed) => { const all = (get().songs ?? []).map((s) => s.id), n = get().now; set({ mixed, order: mixed ? deal(all, n?.kind === "song" ? n.id : null) : all }); hold(); },
  close: () => { quiet(); set({ now: null, going: false, busy: false, cover: null, at: 0, long: 0 }); if (navigator.mediaSession) navigator.mediaSession.metadata = null; },
}));

/** What was left here last time. Quiet, until it is pressed. */
export function recall() {
  const h = held(), n = (v: unknown, or: number) => (typeof v === "number" && v >= 0 && v <= 1 ? v : or);
  useSound.setState({ ...(h.mix ? { mix: tidyMix(h.mix) } : {}), volume: n(h.volume, 0.7), loud: n(h.loud, 0.8), withFocus: h.withFocus === true, mixed: h.mixed === true, again: h.again === "off" || h.again === "one" ? h.again : "all" });
}
/** Songs and stations go down with the rest as the timer runs out. */
export const dim = (k: number) => { const v = useSound.getState().loud * k; if (song) song.volume = v; if (air) air.volume = v; };
