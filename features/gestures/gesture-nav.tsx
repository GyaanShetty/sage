"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CircleHelp, Hand as HandIcon, RotateCw, X } from "lucide-react";
import { useShellStore } from "@/features/shell/store";
import { pageAt, PAGES } from "@/features/shell/components/pages";
import { BONES, Press, type Hand } from "./read";
import { HandCamera, whyNot } from "./hands";
import "./gestures.css";

/** A pose has to last this long. Fingers pass through most shapes on the way to others. */
const POSE_HOLD_MS = 260, POSE_COOLDOWN = 800;
/** The cursor covers the whole screen from the middle of the picture, so no corner needs a stretch. */
const REACH_X = 0.2, REACH_Y = 0.22;
/** How far a pinch travels before it is a drag, in px. */
const SLOP = 24, DRAG_GAIN = 1.6, CLICK_COOLDOWN = 300;
/** Holding still on something is the other way to press it, for hands that find a pinch hard. Only while pointing. */
const DWELL_MS = 900, DWELL_SLOP = 26;
/** Pointing near the top or bottom moves the page. */
const EDGE_BAND = 0.12, EDGE_SPEED = 14;
/** With every page up, the pick moves along by one for this much of the picture. */
const SLIDE_PER_STEP = 0.075;
/** A fist slid this far sideways changes page. */
const FIST_SLIDE = 0.16, NAV_COOLDOWN = 1000;

const PRESS = "button, a, input, select, textarea, summary, label, [role='button'], [role='tab'], [role='switch'], [role='option']";
const CLICKS = `${PRESS}, .cell, .pane, .expandable`;
const HOW: [string, string][] = [
  ["Move your hand", "moves the cursor"], ["Pinch", "presses what it is on"], ["Pinch and move", "drags the page or a slider"], ["Point and hold still", "presses after a moment"], ["Point at the top or bottom", "scrolls"],
  ["Fist, slid sideways", "next or previous page"], ["Thumb and little finger out", "opens every page"], ["Slide, then make an OK", "moves along them, then opens one"], ["Fist", "puts them away"],
];

type Track = "loading" | "searching" | "tracking" | "failed";
const scrolls = (el: Element | null): HTMLElement => {
  for (let e = el as HTMLElement | null; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  return document.querySelector("main") ?? (document.scrollingElement as HTMLElement);
};
/** React listens to the setter it wrapped, so the plain one underneath is used and the change announced. */
const slide = (el: HTMLInputElement, x: number) => {
  const r = el.getBoundingClientRect(), min = Number(el.min || 0), max = Number(el.max || 100), step = Number(el.step) || 1, v = min + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (max - min);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(Math.round(v / step) * step));
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const isRange = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "range";

/**
 * SAGE by hand, through the camera. Off until it is switched on.
 *
 * Space has a camera of its own, so this one lets go of it there.
 */
export function GestureNav() {
  const wanted = useShellStore((s) => s.gestureNav), router = useRouter(), path = usePathname(), enabled = wanted && !path.startsWith("/space");
  const pathRef = useRef(path); pathRef.current = path;
  const video = useRef<HTMLVideoElement>(null), bones = useRef<HTMLCanvasElement>(null), cursor = useRef<HTMLDivElement>(null);
  const [track, setTrack] = useState<Track>("loading"), [status, setStatus] = useState(""), [legend, setLegend] = useState(false), [turn, setTurn] = useState(0), trackRef = useRef<Track>("loading");
  // All of this changes with every picture, and none of it may draw the page again.
  const s = useRef({ side: "", press: new Press(SLOP), hover: null as Element | null, on: null as HTMLElement | null, range: null as HTMLInputElement | null, speed: 0, glide: 0, click: 0, dwell: null as { x: number; y: number; since: number } | null, pages: false, slide: null as number | null, fist: null as number | null, nav: 0, pose: null as { is: string; at: number } | null, posed: 0 });

  const say = useCallback((t: Track) => { if (trackRef.current !== t) { trackRef.current = t; setTrack(t); } }, []);
  const hide = useCallback(() => { const m = s.current; m.hover?.classList.remove("gn-hover"); m.hover = null; m.dwell = null; cursor.current?.classList.remove("on"); }, []);
  const held = (is: string, active: boolean, now: number) => {
    const m = s.current;
    if (!active) { if (m.pose?.is === is) m.pose = null; return false; }
    if (m.pose?.is !== is) { m.pose = { is, at: now }; return false; }
    if (now - m.pose.at < POSE_HOLD_MS || now - m.posed < POSE_COOLDOWN) return false;
    m.posed = now; m.pose = null; return true;
  };
  const flip = useCallback((by: number) => { const at = pageAt(pathRef.current), i = at ? PAGES.indexOf(at) : 0, to = PAGES[Math.min(PAGES.length - 1, Math.max(0, i + by))]; if (to && to !== at) router.push(to.href); }, [router]);

  const onHands = useCallback((hands: Hand[], now: number) => {
    const m = s.current;
    sketch(bones.current, hands);
    say(hands.length ? "tracking" : "searching");
    // The hand that was steering keeps steering, unless the other one pinches.
    const f = hands.find((h) => h.side === m.side && (m.press.down || h.pinch)) ?? (m.press.down ? undefined : hands.find((h) => h.pinch)) ?? hands.find((h) => h.side === m.side) ?? hands[0];
    if (!f) { m.press.step(null, false, now); m.fist = m.slide = null; m.pose = null; m.range = m.on = null; hide(); return; }
    if (m.side !== f.side) { m.side = f.side; m.press.step(null, false, now); }

    if (m.pages) {
      const put = (name: string) => { m.pages = false; m.slide = null; window.dispatchEvent(new CustomEvent(name)); };
      hide();
      if (held("fist", f.fist, now)) return put("sage:nav-close");
      if (held("ok", f.ok, now)) return put("sage:nav-select");
      if (f.ok) return;
      m.slide ??= f.aim.x;
      const steps = Math.trunc((f.aim.x - m.slide) / SLIDE_PER_STEP);
      if (steps) { m.slide += steps * SLIDE_PER_STEP; window.dispatchEvent(new CustomEvent("sage:nav-rotate", { detail: { steps } })); }
      return;
    }
    if (held("shaka", f.shaka, now)) { m.pages = true; m.slide = null; hide(); window.dispatchEvent(new CustomEvent("sage:nav-open")); return; }

    if (f.fist && !m.press.down) {
      hide(); m.fist ??= f.aim.x;
      const by = f.aim.x - m.fist;
      if (Math.abs(by) > FIST_SLIDE && now - m.nav > NAV_COOLDOWN) { m.nav = now; m.fist = f.aim.x; flip(by < 0 ? 1 : -1); }
      return;
    }
    m.fist = null;

    const w = window.innerWidth, h = window.innerHeight, fit = (v: number, r: number) => Math.min(1, Math.max(0, (v - r) / (1 - 2 * r)));
    const p = { x: fit(f.aim.x, REACH_X) * (w - 1), y: fit(f.aim.y, REACH_Y) * (h - 1) }, move = m.press.step(p, f.pinch, now), at = m.press.down && move.did !== "drag" ? move.from : p;
    const c = cursor.current;
    if (c) { c.classList.add("on"); c.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`; c.style.setProperty("--close", String(f.close)); c.dataset.armed = f.pinch ? "1" : "0"; }

    // The cursor lets clicks through, so it never finds itself.
    const under = document.elementFromPoint(at.x, at.y), target = under?.closest(CLICKS) ?? null;
    if (target !== m.hover && !m.press.down) { m.hover?.classList.remove("gn-hover"); target?.classList.add("gn-hover"); m.hover = target; }
    const fire = (el: Element | null) => {
      const press = el?.closest(PRESS) as HTMLElement | null;
      if (!press || now - m.click < CLICK_COOLDOWN) return;
      m.click = now; press.focus?.({ preventScroll: true }); press.click();
      window.dispatchEvent(new CustomEvent("sage:gesture-click"));
      c?.animate([{ scale: "1" }, { scale: "1.7" }, { scale: "1" }], { duration: 220 });
    };

    if (move.did === "down") { m.on = scrolls(under); m.range = isRange(target) ? target : null; m.speed = 0; m.dwell = null; }
    else if (move.did === "drag") {
      if (m.range) slide(m.range, p.x); else if (m.on) { m.on.scrollBy({ top: -move.dy * DRAG_GAIN, behavior: "instant" }); m.speed = m.speed * 0.6 - move.dy * DRAG_GAIN * 0.4; }
    } else if (move.did === "drop") {
      // Let go while moving and the page runs on a little, as it does under a finger.
      const el = m.on; let v = m.range ? 0 : m.speed; cancelAnimationFrame(m.glide);
      const run = () => { if (!el || Math.abs(v) < 0.6) return; el.scrollBy({ top: v, behavior: "instant" }); v *= 0.94; m.glide = requestAnimationFrame(run); };
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) run();
      m.range = m.on = null;
    } else if (move.did === "tap") { if (m.range) slide(m.range, move.from.x); else fire(document.elementFromPoint(move.from.x, move.from.y)); m.range = m.on = null; }
    if (f.pinch) { c?.style.setProperty("--dwell", "0"); return; }

    if (!f.point) { m.dwell = null; c?.style.setProperty("--dwell", "0"); return; }
    const fy = p.y / h, past = fy < EDGE_BAND ? fy - EDGE_BAND : fy > 1 - EDGE_BAND ? fy - (1 - EDGE_BAND) : 0;
    if (past) scrolls(under).scrollBy({ top: (past / EDGE_BAND) * EDGE_SPEED, behavior: "instant" });
    if (!m.dwell || Math.hypot(p.x - m.dwell.x, p.y - m.dwell.y) > DWELL_SLOP) m.dwell = { ...p, since: now };
    const full = target ? (now - m.dwell.since) / DWELL_MS : 0;
    c?.style.setProperty("--dwell", String(Math.min(1, full)));
    if (full >= 1) { m.dwell = { ...p, since: now + 1200 }; fire(target); }
  }, [flip, hide, say]);
  const latest = useRef(onHands); latest.current = onHands;

  useEffect(() => {
    if (!enabled || !video.current) return;
    const m = s.current, cam = new HandCamera(video.current, (h, now) => latest.current(h, now));
    let gone = false;
    say("loading"); setStatus("");
    // It says what failed and stays switched on: a switch that flips itself back leaves nothing to read.
    cam.start().then(() => { if (!gone && trackRef.current === "loading") say("searching"); }, (err) => { if (!gone) { cam.stop(); say("failed"); setStatus(whyNot(err as Error)); } });
    return () => { gone = true; cam.stop(); cancelAnimationFrame(m.glide); hide(); };
  }, [enabled, turn, hide, say]);

  if (!enabled) return null;
  return (
    <div className="gn-wrap">
      {legend && <dl className="gn-legend">{HOW.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      {status && <p className="gn-err" role="alert">{status}</p>}
      <div className={`gn-box ${track}`}>
        <div className="gn-cam"><video ref={video} autoPlay muted playsInline /><canvas ref={bones} width={320} height={180} aria-hidden /></div>
        <div className="gn-chip">
          <HandIcon aria-hidden /><span role="status">{track === "loading" ? "Getting ready" : track === "searching" ? "Show a hand" : track === "tracking" ? "Following" : "Not running"}</span>
          {track === "failed" && <button type="button" onClick={() => setTurn((n) => n + 1)} aria-label="Try the camera again"><RotateCw aria-hidden /></button>}
          <button type="button" onClick={() => setLegend((v) => !v)} aria-expanded={legend} aria-label="How to use your hand"><CircleHelp aria-hidden /></button>
          <button type="button" onClick={() => useShellStore.getState().setGestureNav(false)} aria-label="Switch hand control off"><X aria-hidden /></button>
        </div>
      </div>
      <div ref={cursor} className="gn-cursor" data-armed="0" aria-hidden />
    </div>
  );
}

/** The hand as lines, so you can see what it sees. */
export function sketch(cv: HTMLCanvasElement | null, hands: Hand[]) {
  const g = cv?.getContext("2d"); if (!cv || !g) return;
  g.clearRect(0, 0, cv.width, cv.height); g.lineWidth = 2; g.lineCap = "round";
  for (const h of hands) {
    g.strokeStyle = h.pinch ? "#ffffff" : "rgb(255 255 255 / .7)"; g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(h.pts[a].x * cv.width, h.pts[a].y * cv.height); g.lineTo(h.pts[b].x * cv.width, h.pts[b].y * cv.height); }
    g.stroke();
    if (h.pinch) { g.fillStyle = "#ffffff"; g.beginPath(); g.arc(h.grip.x * cv.width, h.grip.y * cv.height, 6, 0, 7); g.fill(); }
  }
}
