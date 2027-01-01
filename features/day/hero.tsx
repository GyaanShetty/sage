"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ChevronRight, Pause, Play, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { PLATES, plateAt, plateSrc } from "@/components/plates";
import type { Overview } from "@/core/crowler";
import { greeting } from "@/core/home/say";
import type { Life } from "@/core/life";
import { setAs } from "@/core/picture";
import { arrive } from "@/features/glyphs/arrive";
import { become, forget, loadAsked, stopBecoming, useAsked } from "@/features/glyphs/become";
import { keptPhoto, photoFrom } from "@/features/glyphs/photo";
import { keyOf, NAMED, sameAs, type Area } from "@/features/glyphs/shapes";
import { useGlyphs } from "@/features/glyphs/use-glyphs";
import { useFocus } from "@/features/focus/use-focus";
import { TZ } from "@/lib/config";
import { isCalm } from "@/lib/ease";
import { useFeed } from "@/lib/feed";
import { sound } from "@/lib/sound";
import { CELLS, pictures, TASTE, tasteFrom, type Known, type Pick, type Said, type Taste } from "./pictures";
import "./hero.css";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const KEY = "sage-hero", STAY = 8500;
const where = (w: number): Area => (w < 700 ? { x: 0, y: 0.06, w: 1, h: 0.47 } : w < 1000 ? { x: 0.46, y: 0.04, w: 0.54, h: 0.7 } : { x: 0.36, y: 0.02, w: 0.64, h: 0.96 });
const FROM: Partial<Record<Said["id"], string>> = { head: "Marble head. Art Institute of Chicago", horse: "After Muybridge, 1887" };

/**
 * The top of Home: a picture set in type, of whatever today is about.
 *
 * A run is a horse, lunch is a cup, rain is rain. The line under the greeting
 * says why that one is up. A class, a workout or a focus timer stays up for as
 * long as it goes on. The rest of the time, every few seconds the characters leave it and land
 * as the next. Press the picture to hurry it, hold it to keep it, or say what
 * it should be and it becomes that.
 */
export function Hero({ life, failed, now, sets, workout, children }: { life: Life | null; failed: boolean; now: Date | null; sets: number; workout: string | null; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), all = useRef<HTMLElement>(null);
  const [taste, setTaste] = useState<Taste>(TASTE), [photo, setPhoto] = useState(""), [open, setOpen] = useState(false), [err, setErr] = useState("");
  const [up, setUp] = useState<Said | null>(null), [here, setHere] = useState(false), [ready, setReady] = useState(false);
  const sky = useFeed<NonNullable<Known["sky"]>>("/api/weather", { everyMs: 15 * 60_000 }).data, floor = useFeed<Overview>("/api/crowler?limit=12", { everyMs: 15 * 60_000 }).data?.breadth;

  useEffect(() => { try { setTaste(tasteFrom(localStorage.getItem(KEY))); } catch { /* the usual */ } setPhoto(keptPhoto.read()); setHere(true); }, []);
  const change = (t: Partial<Taste>) => setTaste((was) => { const next = { ...was, ...t }; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* it holds until the page closes */ } return next; });

  // A word is set once it has stopped being typed, not a letter at a time.
  const [word, setWord] = useState("");
  useEffect(() => { const t = setTimeout(() => setWord(taste.word.trim()), 380); return () => clearTimeout(t); }, [taste.word]);

  const { list: asked, busy, error } = useAsked(), [ask, setAsk] = useState("");
  const its = taste.pick?.startsWith("asked:") ? asked.find((a) => `asked:${a.id}` === taste.pick) ?? null : null;
  // A likeness needs smaller type than a shape does.
  const { ok, g, show } = useGlyphs(box, { area: where, cell: its && !busy ? Math.max(4, taste.cell * 0.68) : taste.cell, onReady: () => setReady(true) });

  const hm = now ? clock.format(now) : "";
  // The minutes left are for the words. The sand is moved a grain at a time below.
  const run = useFocus((s) => s.run), [left, setLeft] = useState(0);
  const list = useMemo(() => (now ? pictures({ date: date.format(now), hm, slots: life?.slots ?? null, late: life?.late ?? 0, failed, sky, floor, sets, workout, focus: run ? { left, on: run.name } : null }) : []), [now, hm, life, failed, sky, floor, sets, workout, run, left]);
  const make = useCallback(async (what: string, other?: "drawn" | "photo") => { setErr(""); const got = await become(what, { other }); if (got) { setAsk(""); sound.success(); change({ pick: `asked:${got.id}` }); } else if (useAsked.getState().error) sound.error(); }, []);
  // Asked for from another page, it arrives in the address.
  useEffect(() => { loadAsked(); const u = new URL(location.href), what = u.searchParams.get("become"); if (what) { u.searchParams.delete("become"); history.replaceState(history.state, "", u); void make(what); } const on = (e: Event) => void make(String((e as CustomEvent).detail ?? "")); window.addEventListener("sage:become", on); return () => window.removeEventListener("sage:become", on); }, [make]);
  /** What it is set to: the one picked, or null for the day's own. */
  const picked = useMemo<Said | null>(() => {
    const p = taste.pick, day = list.find((x) => x.id === "head")?.say ?? "";
    // While something is being made its name stands there.
    if (busy) return { id: "word", text: setAs(busy.name), say: `${busy.doing}.` };
    if (its) return { id: "photo", photo: its.photo, say: `${its.name}. ${day}`.trim() };
    if (!p || p.startsWith("asked:")) return null;
    if (p === "photo") return photo ? { id: "photo", photo, say: day } : null;
    if (p === "word") return word ? { id: "word", text: word, say: day } : null;
    if (p === "time") return hm ? { id: "time", text: hm, say: day } : null;
    return list.find((x) => x.id === p) ?? { id: p as Said["id"], say: day };
  }, [taste.pick, word, photo, list, hm, busy, its]);

  const s = useRef({ list, up, begun: false }); s.current.list = list; s.current.up = up;
  const turn = useCallback((p: Said, secs?: number) => { setUp(p); void show(p, secs); }, [show]);
  const next = useCallback(() => { const { list: l, up: u } = s.current; if (!l.length) return; const at = l.findIndex((x) => sameAs(x, u)), n = l[(at + 1) % l.length]; if (n && !sameAs(n, u)) turn(n); }, [turn]);
  /** By itself it only goes between the things going on now, when there are any. */
  const drift = useCallback(() => { const { list: l, up: u } = s.current, on = l.filter((x) => x.now), at = on.findIndex((x) => sameAs(x, u)); if (!on.length) next(); else if (at < 0 || on.length > 1) turn(on[(at + 1) % on.length]); }, [next, turn]);

  // The first one waits for the day to be read, but not for long: coming in, the mark stands there meanwhile.
  const known = !!life || failed, came = useRef<number | null>(null);
  useEffect(() => {
    if (!ready || s.current.begun) return;
    const quiet = isCalm();
    if (came.current === null) { if (!quiet && arrive.take()) { came.current = performance.now() + 1750; void show({ id: "mark" }, 1.3); } else came.current = 0; }
    const from = came.current, t = setTimeout(() => { const p = picked ?? s.current.list[0]; if (!p || s.current.begun) return; s.current.begun = true; turn(p, from ? 2 : 1.5); }, Math.max(from - performance.now(), known || quiet ? 0 : 900));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it can draw and there is something to
  }, [ready, known, !!list.length]);
  const lead = useRef("");
  // Whatever is up is kept true: the minute turns over, a run is ticked off.
  useEffect(() => {
    if (!s.current.begun || !list.length) return;
    // Something has just begun, so it is shown at once.
    const on = list.find((x) => x.now), began = on ? keyOf(on) : "", fresh = !!began && began !== lead.current && !taste.hold; lead.current = began;
    const u = s.current.up, same = picked ?? (fresh ? on! : list.find((x) => sameAs(x, u)) ?? list[0]);
    if (!u || keyOf(same) !== keyOf(u)) turn(same, sameAs(same, u) ? 1.1 : 2); else if (same.say !== u.say) setUp(same);
  }, [picked, list, turn, taste.hold]);
  useEffect(() => {
    if (!ready || picked || taste.hold || open) return;
    const t = setInterval(() => { if (!document.hidden && !isCalm() && !all.current?.querySelector("input:focus")) drift(); }, STAY);
    return () => clearInterval(t);
  }, [ready, picked, taste.hold, open, drift, up]);
  // The one after this is built while this one is up.
  useEffect(() => { if (!up || picked) return; const at = list.findIndex((x) => sameAs(x, up)), n = list[(at + 1) % list.length], t = setTimeout(() => { if (n) g.current?.ahead(n); }, 2600); return () => clearTimeout(t); }, [up, list, picked, g]);

  useEffect(() => {
    const flow = () => { const ms = run ? Math.max(0, run.ends - Date.now()) : 0; setLeft(Math.floor(ms / 60_000)); if (g.current) g.current.level = run ? Math.min(1, ms / (run.mins * 60_000)) : -1; };
    flow(); if (!run) return;
    const t = setInterval(flow, 1000); return () => clearInterval(t);
  }, [run, ready, g]);

  const press = () => { if (picked) return; sound.tick(); next(); };
  const pick = (p: Pick | null) => { setErr(""); sound.tick(); change({ pick: p }); if (!p) s.current.up = null; };
  const bring = async (f?: File) => {
    if (!f) return; setErr("");
    try { const made = await photoFrom(f); setPhoto(made); change({ pick: "photo" }); if (!keptPhoto.write(made)) setErr("It is up, but this browser had no room to keep it."); } catch { setErr("That file could not be opened as a picture. Try a JPEG or a PNG."); }
  };
  const plate = plateAt(now ? Number(hm.slice(0, 2)) : 12), hello = now ? greeting(Number(hm.slice(0, 2))) : "Hello", [a, ...b] = hello.split(" ");

  return (
    <section ref={all} className={`hr${here && now ? " here" : ""}${ok ? " lit" : ""}${open ? " open" : ""}`} aria-label="Today, in a picture" onKeyDown={(e) => { if (e.key === "Escape" && open) setOpen(false); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      {ok === false && <img className="hr-img" src={plateSrc(plate)} alt={PLATES[plate].alt} style={{ objectPosition: PLATES[plate].at }} />}
      <div ref={box} className="hr-gl" onClick={press} />
      <div className="hr-in">
        <h1>{a}{b.length > 0 && <> <br />{b.join(" ")}</>}</h1>
        <p className="hr-say" key={up?.say ?? ""}>{up?.say ?? list[0]?.say ?? " "}</p>
        {children}
      </div>
      {ok && (
        <div className="hr-do">
          <form onSubmit={(e) => { e.preventDefault(); if (busy) stopBecoming(); else if (ask.trim()) void make(ask); }}>
            <input value={busy ? busy.doing : ask} readOnly={!!busy} onChange={(e) => { setAsk(e.target.value); if (error) useAsked.setState({ error: "" }); }} maxLength={160} placeholder="Turn into anything" aria-label="Say what the picture should become" autoComplete="off" enterKeyHint="go" />
            <button data-off={!busy && !ask.trim() ? "" : undefined} aria-label={busy ? "Stop" : "Make it"} title={busy ? "Stop" : "Make it"}>{busy ? <X aria-hidden /> : <ArrowRight aria-hidden />}</button>
            <span className="sr-only" role="status">{busy ? busy.doing.replace(/ in \d+ s$/, " soon") : ""}</span>
          </form>
          {its && !its.only && !busy && <button onClick={() => void make(its.ask, its.from)} aria-label="Another picture of it" title="Another picture of it"><RefreshCw aria-hidden /></button>}
          {!picked && <button onClick={press} aria-label="Next picture" title="Next picture"><ChevronRight aria-hidden /></button>}
          {!picked && <button onClick={() => change({ hold: !taste.hold })} aria-pressed={taste.hold} aria-label="Keep this picture" title={taste.hold ? "Let it change" : "Keep this picture"}>{taste.hold ? <Play aria-hidden /> : <Pause aria-hidden />}</button>}
          <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="hr-own" aria-label="Choose the picture" title="Choose the picture"><SlidersHorizontal aria-hidden /></button>
        </div>
      )}
      {ok && error && <p className="hr-err" role="alert">{error}</p>}
      {ok && open && (
        <div className="hr-own" id="hr-own" role="group" aria-label="The picture">
          <div>
            <button aria-pressed={!picked} onClick={() => pick(null)}>What today is about</button>
            {NAMED.map((n) => <button key={n.id} aria-pressed={picked?.id === n.id} onClick={() => pick(n.id)}>{n.name}</button>)}
            {photo && <button aria-pressed={taste.pick === "photo"} onClick={() => pick("photo")}>Your photo</button>}
          </div>
          {asked.length > 0 && <div role="group" aria-label="Asked for">{asked.map((a) => <span key={a.id} className="kept"><button aria-pressed={its?.id === a.id} onClick={() => pick(`asked:${a.id}`)}>{a.name}</button><button aria-label={`Remove ${a.name}`} title="Remove" onClick={() => { forget(a.id); if (its?.id === a.id) pick(null); }}><X aria-hidden /></button></span>)}</div>}
          <div>
            <input value={taste.word} maxLength={12} placeholder="A word of yours" aria-label="A word to set as the picture" onChange={(e) => change({ word: e.target.value, pick: e.target.value.trim() ? "word" : null })} />
            <label className="file">{photo ? "Another photo" : "Use a photo"}<input type="file" accept="image/*" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ""; }} /></label>
            {photo && <button onClick={() => { setPhoto(""); keptPhoto.write(""); if (taste.pick === "photo") change({ pick: null }); }}>Remove photo</button>}
          </div>
          <label className="size"><span>Fine</span><input type="range" min={CELLS.min} max={CELLS.max} step={0.5} value={taste.cell} aria-label="Size of the characters" onChange={(e) => change({ cell: Number(e.target.value) })} /><span>Large</span></label>
          <p role={err ? "alert" : undefined}>{err || "What you ask for is sent to Pollinations or Wikipedia to be drawn or found, without your name. A photo of yours never leaves this browser."}</p>
        </div>
      )}
      <small className="k-credit">{ok === false ? PLATES[plate].credit : its && !busy ? (its.href ? <a href={its.href} target="_blank" rel="noreferrer">{its.credit}</a> : its.credit) : (up && FROM[up.id]) || ""}</small>
    </section>
  );
}
