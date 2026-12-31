"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CameraOff, Eraser, Hand as HandIcon, Headset, ImageDown, Maximize, PenLine, Rotate3d, SwitchCamera, Undo2, X, LayoutGrid } from "lucide-react";
import { whyNot, HandCamera } from "@/features/gestures/hands";
import { Press, type Hand } from "@/features/gestures/read";
import type { Room } from "./room";
import { onScreen, PANELS, type PanelId } from "./view";
import { useSheets } from "./sheets";
import "@/components/kit.css";
import "@/components/page.css";
import "./space.css";

const SHOWN = "sage-space-on", FIRST: PanelId[] = ["today", "water", "tasks", "next", "globe"];
type Eye = "off" | "starting" | "on" | "failed";

/**
 * Space: SAGE's panels in the air in front of you.
 *
 * On a laptop the camera faces you and your hands move them. On a phone the
 * camera faces the room and they stand in it. Where the browser can place
 * things in a real room, or drive a headset, there is a button for that. With
 * no camera at all it works with a mouse or a finger.
 */
export function SpaceView() {
  const stage = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), glass = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), room = useRef<Room | null>(null), cam = useRef<HandCamera | null>(null), taps = useRef<Record<string, Press>>({}), lit = useRef<Element | null>(null);
  const [ready, setReady] = useState(false), [bad, setBad] = useState(""), [shown, setShown] = useState<PanelId[]>(FIRST), [minute, setMinute] = useState(0), [eye, setEye] = useState<Eye>("off"), [facing, setFacing] = useState<"user" | "environment">("user"), [phone, setPhone] = useState(false);
  const [pen, setPen] = useState(false), [lines, setLines] = useState(0), [said, setSaid] = useState(""), [seen, setSeen] = useState(0), [real, setReal] = useState<{ ar: boolean; vr: boolean }>({ ar: false, vr: false }), [inside, setInside] = useState(false);
  const tell = useCallback((s: string) => setSaid(s), []), sheets = useSheets(shown, minute, tell);
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(""), 3500); return () => clearTimeout(t); }, [said]);
  useEffect(() => { setMinute(Date.now()); const t = setInterval(() => setMinute(Date.now()), 15_000); return () => clearInterval(t); }, []);

  useEffect(() => {
    let live = true, watch: ResizeObserver | null = null;
    try { const k = JSON.parse(localStorage.getItem(SHOWN) ?? "null") as unknown; if (Array.isArray(k)) setShown(PANELS.map((p) => p.id).filter((id) => k.includes(id))); } catch { /* the usual ones */ }
    const coarse = matchMedia("(pointer: coarse)").matches; setPhone(coarse); if (coarse) setFacing("environment");
    void import("./room").then(({ Room }) => {
      if (!live || !glass.current || !stage.current) return;
      const r = new Room(glass.current, () => setLines(r.drawn)); room.current = r;
      const fit = () => { if (stage.current) r.size(stage.current.clientWidth, stage.current.clientHeight); }; watch = new ResizeObserver(fit); watch.observe(stage.current); fit(); setReady(true);
    }).catch(() => { if (live) setBad("This browser can't draw in 3D. Try Chrome or Edge with graphics acceleration on."); });
    for (const k of ["ar", "vr"] as const) void navigator.xr?.isSessionSupported(`immersive-${k}`).then((ok) => { if (live && ok) setReal((v) => ({ ...v, [k]: true })); }, () => {});
    return () => { live = false; watch?.disconnect(); cam.current?.stop(); room.current?.gone(); room.current = null; lit.current?.classList.remove("gn-hover"); };
  }, []);
  useEffect(() => { if (!ready) return; room.current?.show(shown); for (const id of shown) { const s = sheets[id]; if (s) room.current?.sheet(id, s); } }, [ready, shown, sheets]);
  useEffect(() => { if (room.current) room.current.draw = pen; }, [pen, ready]);

  /* ── hands ── */
  const onHands = useCallback((hands: Hand[], now: number) => {
    const r = room.current, v = video.current, box = stage.current?.getBoundingClientRect(); if (!r || !v || !box) return;
    const pic = { w: v.videoWidth, h: v.videoHeight }, skip = new Set<string>(); let hot: Element | null = null;
    for (const side of ["Left", "Right"] as const) {
      const h = hands.find((x) => x.side === side), t = (taps.current[side] ??= new Press(40)); if (!h) { t.step(null, false, now); continue; }
      const f = onScreen(h.grip.x, h.grip.y, pic, { w: box.width, h: box.height }), p = { x: box.left + ((f.x + 1) / 2) * box.width, y: box.top + ((1 - f.y) / 2) * box.height };
      // The bar along the bottom is ordinary buttons, and a hand can press those as well.
      const el = document.elementFromPoint(p.x, p.y)?.closest(".sp-bar button:not(:disabled), .sp-bar a") ?? null, m = t.step(p, h.pinch, now), began = m.did === "none" ? null : document.elementFromPoint(m.from.x, m.from.y)?.closest(".sp-bar button:not(:disabled), .sp-bar a") as HTMLElement | null;
      if (el || (t.down && began)) skip.add(`hand${side}`);
      if (el) hot = el;
      if (m.did === "tap" && began) began.click();
    }
    if (hot !== lit.current) { lit.current?.classList.remove("gn-hover"); hot?.classList.add("gn-hover"); lit.current = hot; }
    r.hands(hands, pic, skip); setSeen(hands.length);
  }, []);
  const look = useCallback(async (way: "user" | "environment") => {
    cam.current?.stop(); if (!video.current) return;
    const c = new HandCamera(video.current, onHands); cam.current = c; setEye("starting"); setSaid("");
    try {
      // Turning with the phone needs asking for on an iPhone, and has to be asked from the press itself.
      const D = typeof DeviceOrientationEvent === "undefined" ? null : (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> });
      if (way === "environment") await D?.requestPermission?.().catch(() => "denied");
      await c.start({ facing: way }); if (cam.current === c) setEye("on");
    } catch (e) { if (cam.current === c) { c.stop(); setEye("failed"); setSaid(whyNot(e)); } }
  }, [onHands]);
  const shut = useCallback(() => { cam.current?.stop(); cam.current = null; room.current?.hands([], { w: 1, h: 1 }, new Set()); setEye("off"); setSeen(0); }, []);
  const back = facing === "environment";
  useEffect(() => {
    if (eye !== "on" || !back) return;
    const lean = (e: DeviceOrientationEvent) => { if (e.alpha !== null && e.beta !== null && e.gamma !== null) room.current?.lean(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? 0); };
    window.addEventListener("deviceorientation", lean); return () => { window.removeEventListener("deviceorientation", lean); room.current?.still(); };
  }, [eye, back]);

  // In a real room a tap on the bar is for the bar, not for whatever stands behind it.
  useEffect(() => { const el = bar.current, mine = (e: Event) => e.preventDefault(); el?.addEventListener("beforexrselect", mine); return () => el?.removeEventListener("beforexrselect", mine); }, []);

  /* ── mouse and finger ── */
  const at = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2] as const; }, name = (e: React.PointerEvent) => (e.pointerType === "mouse" ? "mouse" : `touch${e.pointerId}`);
  const go = async (mode: "immersive-ar" | "immersive-vr") => {
    const r = room.current; if (!r || !stage.current) return; shut();
    try { await r.enter(mode, stage.current, () => setInside(false)); setInside(true); } catch { setSaid(mode === "immersive-ar" ? "Your phone wouldn't start AR. It needs Google Play Services for AR." : "The headset didn't start."); }
  };
  const flip = (id: PanelId) => setShown((s) => { const next = s.includes(id) ? s.filter((x) => x !== id) : [...s, id]; try { localStorage.setItem(SHOWN, JSON.stringify(next)); } catch { /* until the page goes */ } return next; });
  const shoot = async () => { const b = await room.current?.photo(eye === "on" ? video.current : null, !back); if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "sage-space.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const other = () => { const to = back ? "user" : "environment"; setFacing(to); if (eye === "on") void look(to); };

  return (
    <div className={`sp ${inside ? "in" : ""}`} ref={stage} data-eye={eye}>
      <h1 className="sr-only">Space</h1>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {eye !== "on" && <img className="sp-back" src="/plates/night.webp" alt="" />}
      <video ref={video} className={back ? "" : "mirror"} autoPlay muted playsInline aria-hidden />
      <canvas ref={glass} tabIndex={0} aria-label="Your panels. Drag one to move it, drag the space between to look round, and scroll to turn." aria-describedby="sp-words"
        onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } room.current?.touch(name(e), ...at(e), false); room.current?.touch(name(e), ...at(e), true); }}
        onPointerMove={(e) => { room.current?.touch(name(e), ...at(e), e.buttons > 0); if (e.pointerType === "mouse") e.currentTarget.style.cursor = pen ? "crosshair" : room.current?.over(...at(e)) ? "grab" : "default"; }}
        onPointerUp={(e) => { room.current?.touch(name(e), ...at(e), false); if (e.pointerType !== "mouse") room.current?.point(name(e), null, false); }}
        onPointerCancel={(e) => room.current?.point(name(e), null, false)} onPointerLeave={(e) => { if (!e.buttons) room.current?.point(name(e), null, false); }}
        onWheel={(e) => room.current?.turn((e.deltaX || e.deltaY) * -0.001)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") room.current?.turn(0.12); else if (e.key === "ArrowRight") room.current?.turn(-0.12); }} />

      {bad ? <p className="sp-say" role="alert">{bad}</p> : <p className="sp-say" role="status">{said || (eye === "starting" ? "Getting the camera and the hand model ready" : eye === "on" && !inside ? (seen ? "" : "Hold a hand up. Pinch to press, pinch and move to carry, use two hands to resize.") : "")}</p>}
      {ready && (eye === "off" || eye === "failed") && !inside && (
        <div className="sp-start">
          <button type="button" className="act go" onClick={() => void look(facing)}><HandIcon aria-hidden /> {eye === "failed" ? "Try the camera again" : "Use my hands"}</button>
          {real.ar && <button type="button" className="act" onClick={() => void go("immersive-ar")}><Rotate3d aria-hidden /> Place in my room</button>}
          {real.vr && <button type="button" className="act" onClick={() => void go("immersive-vr")}><Headset aria-hidden /> Open in my headset</button>}
          <small>The picture stays in this browser. {phone ? "A finger works too." : "The mouse works too."}</small>
        </div>
      )}

      <div className="sp-bar" ref={bar}>
        <div className="sp-set" role="group" aria-label="Panels">{PANELS.map((p) => <button key={p.id} type="button" aria-pressed={shown.includes(p.id)} onClick={() => flip(p.id)}>{p.name}</button>)}</div>
        <div className="sp-set" role="group" aria-label="Tools">
          <button type="button" aria-pressed={pen} onClick={() => setPen(!pen)} title="Draw in the air"><PenLine aria-hidden /><span className="sr-only">Draw in the air</span></button>
          {lines > 0 && <><button type="button" onClick={() => { room.current?.undo(); setLines(room.current?.drawn ?? 0); }} title="Take back the last line"><Undo2 aria-hidden /><span className="sr-only">Take back the last line</span></button><button type="button" onClick={() => { room.current?.wipe(); setLines(0); }} title="Clear the drawing"><Eraser aria-hidden /><span className="sr-only">Clear the drawing</span></button></>}
          <button type="button" onClick={() => room.current?.tidy()} title="Put everything back"><LayoutGrid aria-hidden /><span className="sr-only">Put everything back</span></button>
          {inside ? <button type="button" onClick={() => room.current?.leave()} title="Leave"><X aria-hidden /><span className="sr-only">Leave</span></button> : <>
            <button type="button" onClick={() => void shoot()} title="Save a picture"><ImageDown aria-hidden /><span className="sr-only">Save a picture</span></button>
            {phone && <button type="button" onClick={other} title="Use the other camera"><SwitchCamera aria-hidden /><span className="sr-only">Use the other camera</span></button>}
            <button type="button" aria-pressed={eye === "on"} disabled={eye === "starting"} onClick={() => (eye === "on" ? shut() : void look(facing))} title={eye === "on" ? "Camera off" : "Camera on"}>{eye === "on" ? <CameraOff aria-hidden /> : <Camera aria-hidden />}<span className="sr-only">Camera</span></button>
            <button type="button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void stage.current?.requestFullscreen?.().catch(() => {}); }} title="Full screen"><Maximize aria-hidden /><span className="sr-only">Full screen</span></button>
          </>}
        </div>
      </div>
      <div className="sr-only" id="sp-words">{shown.map((id) => { const s = sheets[id]; return s && <section key={id}><h2><Link href={s.href} tabIndex={-1}>{s.title}</Link></h2><ul>{s.words.map((w, i) => <li key={i}>{w}</li>)}</ul></section>; })}</div>
    </div>
  );
}
