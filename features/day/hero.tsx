"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { PLATES, plateAt, plateSrc } from "@/components/plates";
import type { Life, Slot } from "@/core/life";
import { greeting } from "@/core/home/say";
import { arrive, clamp, easeOut, eyeMix, framed, meridian, mix, resting } from "@/features/earth/dive";
import { height } from "@/features/earth/sun";
import { useScene } from "@/features/earth/use-scene";
import { TZ } from "@/lib/config";
import { isCalm } from "@/lib/ease";
import { sound } from "@/lib/sound";
import { onArc, type Bead } from "./arc";
import "./hero.css";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const seenOn = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const hourOf = (d: Date) => { const [h, m] = clock.format(d).split(":").map(Number); return h + m / 60; };
const said = (h: number) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
/** The server and the browser don't agree on the last digit of a sine. */
const tenth = (n: number) => Math.round(n * 10) / 10;
const DIVE = 2.9;

/**
 * The top of Home: the planet as it is now, and the day bent round it.
 *
 * The clouds are yesterday's, from a satellite. The light is this minute's.
 * The line over the edge is today from midnight to midnight, with what is in
 * it. Take hold of it and the sun goes with you; take hold of the ground and
 * that turns instead. Let go and it comes back to now.
 */
export function Hero({ life, failed, now, children }: { life: Life | null; failed: boolean; now: Date | null; children: ReactNode }) {
  const box = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }), [hour, setHour] = useState<number | null>(null), [day, setDay] = useState("");
  const [here, setHere] = useState(false);
  const f = useMemo(() => framed(size.w || 1200, size.h || 680), [size]);
  const s = useRef({ from: 0, start: -1, spin: 0, push: 0, want: null as number | null, at: null as number | null, px: 0, py: 0, ex: 0, ey: 0, grip: "" as "" | "arc" | "ground", x: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, asked: false });
  const lon = useMemo(() => meridian(), []);
  const today = now ? hourOf(now) : null;

  useEffect(() => {
    const el = box.current; if (!el) return;
    const o = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    const l = s.current; l.from = arrive.take() && !isCalm() ? 1 : 0;
    const t = setTimeout(() => setHere(true), l.from ? DIVE * 330 : 60);
    return () => { o.disconnect(); clearTimeout(t); clearTimeout(l.timer); };
  }, []);

  const ok = useScene(cv, ({ scene, w, h, dpr, t, dt, still }) => {
    const l = s.current;
    if (!l.asked) {
      l.asked = true;
      void fetch("/api/earth").then(async (r) => { if (r.status !== 200) return; const d = r.headers.get("x-earth-day") ?? "", b = await r.blob(); if (await scene.load("now", b)) { setDay(d); } }).catch(() => undefined);
    }
    if (!scene.ready) return;
    if (l.start < 0) l.start = t;
    const real = hourOf(new Date()), want = l.want ?? real;
    // Settles on the hour asked for. A finger on the line is followed closely, and let go it floats back.
    l.at = still || l.at === null ? want : l.at + (want - l.at) * Math.min(1, dt * (l.grip === "arc" ? 14 : 3.2));
    if (l.grip !== "ground") { l.push *= Math.exp(-dt * 2.4); l.spin = (l.spin + l.push * dt) * Math.exp(-dt * (Math.abs(l.push) > 2 ? 0.1 : 1.1)); }
    l.ex += (l.px - l.ex) * Math.min(1, dt * 3); l.ey += (l.py - l.ey) * Math.min(1, dt * 3);
    const base = new Date(Date.now() + (l.at - real) * 3_600_000), fr = framed(w, h), rest = resting(fr, lon, base);
    const sway = still ? 0 : Math.sin(t * 0.075) * 5;
    rest.eye = { ...rest.eye, lon: rest.eye.lon + sway + l.spin - l.ex * 2.4, lat: rest.eye.lat - l.ey * 1.6 };
    const k = l.from && !still ? clamp((t - l.start) / DIVE) : 1;
    if (k < 1) {
      // Comes in fast and close, and pulls back until the edge of the world is in the picture.
      const e = easeOut(k);
      rest.r = mix(fr.r * 1.75, rest.r, e); rest.y = mix(h * 0.5, rest.y, e);
      rest.eye = eyeMix({ lat: 14, lon: lon - 46, roll: 40 }, rest.eye, e); rest.gain = easeOut(k * 2.4);
    }
    scene.planet(rest, dpr, dt || 1);
  }, { fps: hour !== null || !here ? 60 : 30, redraw: `${hour}${day}${now?.getTime()}` });

  const slots = life?.slots ?? [];
  const timed = slots.filter((x) => x.at !== "any time"), beads = useMemo(() => onArc(timed.map((x) => ({ hour: Number(x.at.slice(0, 2)) + Number(x.at.slice(3, 5)) / 60, text: x.text })), f), [life, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const Ra = f.r + 20, cy = f.top + f.r, reach = Math.asin(clamp((f.w / 2 - (f.w < 700 ? 22 : 46)) / Ra, 0.2, 0.96));
  const put = (h: number, by = 0) => { const a = ((h - 12) / 12) * reach; return { x: tenth(f.w / 2 + Math.sin(a) * (Ra + by)), y: tenth(cy - Math.cos(a) * (Ra + by)) }; };
  const readHour = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(), k = f.w / (r.width || 1), x = (e.clientX - r.left) * k - f.w / 2, y = cy - (e.clientY - r.top) * k; return { h: clamp((Math.atan2(x, y) / reach) * 12 + 12, 0, 23.99), off: Math.hypot(x, y) - Ra }; };

  const look = useCallback((h: number | null) => { s.current.want = h; setHour(h); }, []);
  const later = () => { const l = s.current; clearTimeout(l.timer); l.timer = setTimeout(() => look(null), 2600); };
  const down = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("a, button, input, form, textarea, select")) return;
    const { h, off } = readHour(e), l = s.current;
    if (off > 60 || e.button) return;
    l.grip = Math.abs(off) < 34 ? "arc" : "ground"; l.x = e.clientX; clearTimeout(l.timer);
    if (l.grip === "ground" && e.pointerType === "touch") { l.grip = ""; return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (l.grip === "arc") { sound.tick(); look(h); } else l.push = 0;
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const l = s.current;
    if (l.grip === "arc") look(readHour(e).h);
    else if (l.grip === "ground") { const d = ((e.clientX - l.x) / f.r) * 57; l.x = e.clientX; l.spin += d; l.push = d * 40; }
    else if (e.pointerType === "mouse") { const r = e.currentTarget.getBoundingClientRect(); l.px = ((e.clientX - r.left) / r.width) * 2 - 1; l.py = ((e.clientY - r.top) / r.height) * 2 - 1; }
  };
  const up = () => { const l = s.current; if (l.grip === "arc") later(); l.grip = ""; };
  const key = (e: KeyboardEvent) => {
    const from = hour ?? today ?? 12, to = { ArrowRight: from + 0.5, ArrowUp: from + 0.5, ArrowLeft: from - 0.5, ArrowDown: from - 0.5, PageUp: from + 3, PageDown: from - 3, Home: 0, End: 23.5 }[e.key];
    if (e.key === "Escape" && hour !== null) { look(null); return; }
    if (to === undefined) return;
    e.preventDefault(); clearTimeout(s.current.timer); look(clamp(to, 0, 23.99)); later();
  };

  const shown = hour ?? today, on = shown === null ? null : on_(timed, shown);
  const late = life?.late ?? 0, ahead = slots.find((x) => !x.past && !x.done && x.at !== "any time");
  const up_ = shown === null || !now ? null : height(new Date(now.getTime() + (shown - (today ?? shown)) * 3_600_000), 19, lon - 3);
  const line = hour !== null
    ? [on ? `${on.text} at ${on.at}.` : "Nothing at this hour.", up_ === null ? "" : up_ > 6 ? "The sun is up." : up_ > -6 ? "The sun is on the edge." : "It is dark."].filter(Boolean).join(" ")
    : [now ? `${date.format(now)}.` : "", !life ? (failed ? "The day could not be read." : "") : [late ? `${late} ${late === 1 ? "task is" : "tasks are"} late.` : "", ahead ? `${ahead.text} at ${ahead.at}.` : late ? "" : "Nothing else has a time today."].filter(Boolean).join(" ")].filter(Boolean).join(" ");
  const word = hour !== null ? said(hour) : today === null ? "Hello" : greeting(Math.floor(today));
  const arcPath = `M${put(0).x} ${put(0).y}A${Ra} ${Ra} 0 0 1 ${put(24).x} ${put(24).y}`, sun = shown === null ? null : put(shown), plate = plateAt(Math.floor(today ?? 12));

  return (
    <section ref={box} className={`hr${here ? " here" : ""}${hour !== null ? " held" : ""}${ok ? " lit" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { s.current.px = s.current.py = 0; }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      {ok === false && <img className="hr-img" src={plateSrc(plate)} alt={PLATES[plate].alt} style={{ objectPosition: PLATES[plate].at }} />}
      <h1 key={hour === null ? "w" : "t"} style={{ top: Math.max(18, f.top - (f.w < 700 ? 34 + f.w * 0.15 : 26 + Math.min(190, f.w * 0.127))) }}>{word}</h1>
      <canvas ref={cv} role="img" aria-label="The Earth, lit as it is now" />
      <svg className="hr-arc" width={f.w} height={f.h} aria-hidden>
        <path className="all" d={arcPath} />
        {sun && today !== null && <path className="gone" d={`M${put(0).x} ${put(0).y}A${Ra} ${Ra} 0 0 1 ${put(Math.min(shown!, 24)).x} ${put(Math.min(shown!, 24)).y}`} />}
        {Array.from({ length: 25 }, (_, h) => { const a = put(h), b = put(h, h % 6 ? 5 : 11); return <line key={h} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={h % 6 ? "" : "six"} />; })}
        {[6, 18].map((h) => { const p = put(h, 24); return <text key={h} x={p.x} y={p.y + 4} textAnchor="middle">{String(h).padStart(2, "0")}</text>; })}
        {beads.map((b) => { const p = put(b.hour); return <g key={b.id} className={shown !== null && b.hour < shown ? "past" : ""}>{b.row >= 0 && <line className="stem" x1={p.x} y1={p.y} x2={p.x} y2={p.y + 26 + b.row * 34} />}<circle cx={p.x} cy={p.y} r="4.5" /></g>; })}
        {sun && <g className="sun"><circle cx={sun.x} cy={sun.y} r="15" /><circle cx={sun.x} cy={sun.y} r="6.5" /></g>}
      </svg>
      {beads.filter((b) => b.row >= 0).map((b) => { const p = put(b.hour); return <span key={b.id} className={`hr-bead${on && on.text === b.text && hour !== null ? " on" : ""}${shown !== null && b.hour < shown ? " past" : ""}`} style={{ left: clamp(p.x, b.w / 2 + 8, f.w - b.w / 2 - 8), top: p.y + 26 + b.row * 34, maxWidth: b.w }} aria-hidden><b>{said(b.hour)}</b>{b.text}</span>; })}
      {sun && (
        <div
          className="hr-grab" role="slider" tabIndex={0} aria-label="Look at another hour of today" aria-valuemin={0} aria-valuemax={24} aria-valuenow={Math.round(shown! * 10) / 10}
          aria-valuetext={`${said(shown!)}${on ? `, ${on.text}` : ""}${hour === null ? ", now" : ""}`} onKeyDown={key} style={{ left: sun.x, top: sun.y }}
        />
      )}
      <div className="hr-in"><p className="hr-say" role={hour !== null ? "status" : undefined}>{line || " "}</p>{children}</div>
      <small className="k-credit">{ok === false ? PLATES[plate].credit : day ? `The clouds of ${seenOn.format(new Date(`${day}T12:00:00Z`))}, from orbit. NASA` : "The Earth from orbit. NASA"}</small>
    </section>
  );
}

/** What is on at an hour: the last thing begun in the hour and a half before it. */
function on_(slots: Slot[], h: number): Slot | null {
  return slots.filter((x) => { const a = Number(x.at.slice(0, 2)) + Number(x.at.slice(3, 5)) / 60; return a <= h + 0.05 && a > h - 1.5; }).at(-1) ?? null;
}
export type { Bead };
