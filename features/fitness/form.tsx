"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Film, RotateCcw, Square, SwitchCamera, Video, Volume2, VolumeX } from "lucide-react";
import { BONES, FORM, formFor, formMove, reviewOf, sayReps, Watcher, type Body, type FormMove, type Mark, type MoveId, type Now, type Rep } from "@/core/fitness/form";
import { itemOf } from "@/core/fitness/routines";
import { whyNot } from "@/features/gestures/hands";
import type { GymState } from "@/features/health/use-gym";
import { Big } from "@/components/kit";
import { sound } from "@/lib/sound";
import { Num } from "./items";
import { PoseCamera } from "./pose";
import type { LiveState } from "./use-routines";
import "./form.css";

/** A body as lines. The joints it's judged on are the bright ones. */
function draw(c: HTMLCanvasElement, b: Body | null, aspect: number, on: boolean) {
  const g = c.getContext("2d"); if (!g) return; const r = c.getBoundingClientRect(), by = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * by), h = Math.round(r.height * by);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  g.clearRect(0, 0, w, h); if (!b) return;
  // The picture is fitted whole inside the frame, so the drawing is too.
  const k = Math.min(w / aspect, h), x0 = (w - k * aspect) / 2, y0 = (h - k) / 2, at = (j: keyof Body["at"]) => [x0 + b.at[j].x * k, y0 + b.at[j].y * k] as const;
  g.lineCap = "round"; g.lineWidth = Math.max(3, k / 170);
  for (const [p, q] of BONES) { if (b.at[p].v < 0.35 || b.at[q].v < 0.35) continue; g.strokeStyle = on ? "#ffffff" : "#8a8a8a"; g.beginPath(); g.moveTo(...at(p)); g.lineTo(...at(q)); g.stroke(); }
  for (const j of ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"] as const) { if (b.at[j].v < 0.35) continue; g.beginPath(); g.arc(...at(j), Math.max(4, k / 110), 0, 7); g.fillStyle = "#101010"; g.fill(); g.lineWidth = Math.max(2, k / 260); g.strokeStyle = "#ffffff"; g.stroke(); g.lineWidth = Math.max(3, k / 170); }
}

/** One rep at its far end, small enough to put eight side by side. */
function Still({ r, bad }: { r: Rep; bad: string[] }) {
  const s = r.end.at, pts = Object.values(s).filter((p) => p.v > 0.35), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys), side = Math.max(Math.max(...xs) - x, Math.max(...ys) - y, 0.05), pad = side * 0.12, cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  return (
    <li className={bad.length ? "off" : ""}>
      <svg viewBox={`${cx - side / 2 - pad} ${(y + Math.max(...ys)) / 2 - side / 2 - pad} ${side + 2 * pad} ${side + 2 * pad}`} role="img" aria-label={`Rep ${r.n} at its far end${bad.length ? `: ${bad.join(", ").toLowerCase()}` : ", nothing to fix"}`}>
        {BONES.map(([p, q]) => (s[p].v > 0.35 && s[q].v > 0.35 ? <line key={p + q} x1={s[p].x} y1={s[p].y} x2={s[q].x} y2={s[q].y} strokeWidth={side * 0.035} /> : null))}
      </svg>
      <span>{r.n}</span>
    </li>
  );
}

const loud = (text: string) => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.15; speechSynthesis.speak(u); } catch { /* no voice on this device */ } };
type Eye = "off" | "starting" | "on" | "done";
interface Ended { move: FormMove; reps: Rep[]; held: number; off: { sag: number; pike: number } }

export function FormCheck({ gym, live }: { gym: GymState; live: LiveState }) {
  const stage = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), glass = useRef<HTMLCanvasElement>(null), pick = useRef<HTMLInputElement>(null), cam = useRef<PoseCamera | null>(null), watch = useRef<Watcher | null>(null), aloud = useRef(false);
  const [id, setId] = useState<MoveId>("squat"), [eye, setEye] = useState<Eye>("off"), [way, setWay] = useState<"user" | "environment">("user"), [clip, setClip] = useState(false), [now, setNow] = useState<Omit<Now, "body"> | null>(null), [said, setSaid] = useState(""), [voice, setVoice] = useState(false), [end, setEnd] = useState<Ended | null>(null);
  const move = formMove(id)!;
  useEffect(() => { const lift = new URLSearchParams(location.search).get("lift"), m = formMove(lift) ?? (lift ? formFor(lift) : undefined); if (m) setId(m.id); }, []);
  useEffect(() => () => cam.current?.stop(), []);

  const see = useCallback((pts: Mark[] | null, aspect: number, at: number) => {
    const w = watch.current; if (!w) return; const was = w.reps.length, held = Math.floor(w.held / 10_000), cue = w.cue, n = w.push(pts, aspect, at);
    if (glass.current) draw(glass.current, n.body, aspect, n.on);
    if (aloud.current) { if (n.reps.length > was) loud(n.cue ? `${n.reps.length}. ${n.cue}` : String(n.reps.length)); else if (w.move.secs && Math.floor(n.held / 10_000) > held) loud(`${Math.floor(n.held / 10_000) * 10} seconds`); else if (w.move.secs && n.cue && n.cue !== cue) loud(n.cue); }
    const { body: _, ...rest } = n; void _;
    setNow((o) => (o && o.hint === rest.hint && o.reps === rest.reps && o.cue === rest.cue && o.on === rest.on && Math.abs(o.deep - rest.deep) < 0.03 && Math.floor(o.held / 1000) === Math.floor(rest.held / 1000) ? o : rest));
  }, []);
  const finish = useCallback(() => {
    cam.current?.stop(); cam.current = null; const w = watch.current; watch.current = null; if (glass.current) draw(glass.current, null, 1, false);
    if (w && (w.reps.length || w.held >= 1000)) { setEnd({ move: w.move, reps: w.reps, held: Math.round(w.held / 1000), off: w.off }); setEye("done"); sound.success(); } else { setEye("off"); setSaid(w ? (w.move.secs ? "No hold was seen." : "No full reps were seen. Check that your whole body is in the picture, side-on.") : ""); }
    setNow(null);
  }, []);
  const go = async (from: "user" | "environment" | File) => {
    cam.current?.stop(); if (!video.current) return;
    const c = new PoseCamera(video.current, see, finish); cam.current = c; watch.current = new Watcher(move); setNow(null); setEnd(null); setSaid(""); setEye("starting"); setClip(typeof from !== "string"); if (typeof from === "string") setWay(from);
    try { await (typeof from === "string" ? c.live(from) : c.clip(from)); if (cam.current === c) setEye((e) => (e === "starting" ? "on" : e)); } catch (e) { if (cam.current === c) { c.stop(); cam.current = null; watch.current = null; setEye("off"); setSaid(/can't play/.test(String((e as Error)?.message)) ? (e as Error).message : whyNot(e, "The form check")); } }
  };
  const turn = () => { const v = !voice; setVoice(v); aloud.current = v; if (v) loud("Counting"); else try { speechSynthesis.cancel(); } catch { /* none here */ } };
  const choose = (m: MoveId) => { if (m === id) return; sound.tick(); cam.current?.stop(); cam.current = null; watch.current = null; if (glass.current) draw(glass.current, null, 1, false); setNow(null); setEnd(null); setSaid(""); setEye("off"); setId(m); };
  const running = eye === "on" || eye === "starting", count = now?.reps.length ?? 0;
  // On a phone it takes the whole screen, over everything else, because you're three steps away from it.
  useEffect(() => {
    const s = stage.current; if (!running || !s || !s.showPopover || !matchMedia("(max-width: 760px)").matches) return;
    s.popover = "manual"; s.showPopover(); return () => { try { s.hidePopover(); } catch { /* already gone */ } s.popover = null; };
  }, [running]);
  // Nobody touches the phone during a set, so it's kept from going to sleep.
  useEffect(() => {
    if (!running) return; let lock: WakeLockSentinel | null = null, on = true;
    const hold = () => { if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => { if (on) lock = l; else void l.release(); }).catch(() => undefined); };
    hold(); document.addEventListener("visibilitychange", hold); return () => { on = false; document.removeEventListener("visibilitychange", hold); void lock?.release().catch(() => undefined); };
  }, [running]);

  return (
    <div className="fm">
      <div className="ft-ask"><div className="pick" role="group" aria-label="Which lift">{FORM.map((m) => <button key={m.id} type="button" aria-pressed={id === m.id} onClick={() => choose(m.id)}>{m.name}</button>)}</div>
        <button type="button" className="act" aria-pressed={voice} onClick={turn}>{voice ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} {voice ? "Counting aloud" : "Count aloud"}</button></div>
      <div className="fm-two">
        <div ref={stage} className={`fm-stage${running ? " on" : ""}`}>
          <div className={way === "user" && !clip ? "mirror" : ""}><video ref={video} muted playsInline aria-label={clip ? "Your clip" : "The camera"} /><canvas ref={glass} aria-hidden /></div>
          {running && <div className="fm-hud">
            <p className="fm-n" aria-live="polite"><b>{move.secs ? Math.floor((now?.held ?? 0) / 1000) : count}</b><span>{move.secs ? "seconds" : count === 1 ? "rep" : "reps"}</span></p>
            <p className="fm-cue" role="status">{eye === "starting" ? "Loading the tracker. The first time takes a few seconds" : now?.hint || now?.cue || (count ? "Good" : now ? "Ready when you are" : "")}</p>
            <i className="fm-deep" aria-hidden><u style={{ transform: `scaleY(${now?.deep ?? 0})` }} /></i>
          </div>}
          {!running && <div className="fm-off">
            <p>{move.stand}</p>
            <div className="gx-acts"><button type="button" className="act go" onClick={() => void go(way)}><Video aria-hidden /> {end ? "Go again" : "Start the camera"}</button><button type="button" className="act" onClick={() => pick.current?.click()}><Film aria-hidden /> Use a clip</button></div>
            <input ref={pick} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void go(f); }} />
            {said && <p className="k-err" role="alert">{said}</p>}
          </div>}
          {running && <div className="fm-acts"><button type="button" className="act go" onClick={finish}><Square aria-hidden /> Done</button>{!clip && <button type="button" className="act" onClick={() => void go(way === "user" ? "environment" : "user")}><SwitchCamera aria-hidden /> Other camera</button>}</div>}
        </div>
        {end ? <After key={`${end.move.id}${end.reps.length}${end.held}`} end={end} gym={gym} live={live} again={() => { setEnd(null); setEye("off"); }} /> : <section className="fm-side">
          <h2>{move.secs ? "What it does" : "What it watches"}</h2>
          {move.checks.length > 0 && <ul className="fm-list">{move.checks.map((c) => <li key={c.id}><b>{c.what}</b><span>{c.fix}</span></li>)}</ul>}
          <p>{move.unseen}</p>
          <p className="k-note">It works from a flat picture, so an angle can be ten degrees out. Use it to spot a habit, and use a coach if something hurts. The video stays on this device and isn&apos;t kept.</p>
        </section>}
      </div>
    </div>
  );
}

const say = (n: number) => `${n} s`;
/** How the set went, and a way to put it in the log. */
function After({ end, gym, live, again }: { end: Ended; gym: GymState; live: LiveState; again: () => void }) {
  const { move: m, reps } = end, r = useMemo(() => reviewOf(m, reps), [m, reps]), [lift, setLift] = useState(() => m.lifts.find((l) => live.live?.items.some((i) => i.lift === l)) ?? m.lifts[0]);
  const last = gym.known.find((k) => k.name === lift)?.best?.kg ?? null, [kg, setKg] = useState<number | null>(null), [n, setN] = useState<number | null>(m.secs ? end.held : reps.length), [kept, setKept] = useState("");
  const keep = () => {
    if (!n || !gym.ready) return; const at = new Date().toISOString(), set = { kg: kg ?? 0, reps: n, at }, l = live.live;
    if (l) {
      // The next set that isn't ticked yet, or one more on the end.
      const i = l.items.findIndex((x) => x.lift === lift), items = i < 0 ? [...l.items, { ...itemOf(lift), sets: [set] }] : l.items.map((x, j) => { if (j !== i) return x; const k = x.sets.findIndex((s) => !s.at && s.kind !== "w"); return { ...x, sets: k < 0 ? [...x.sets, set] : x.sets.map((s, q) => (q === k ? { ...s, ...set } : s)) }; });
      live.change({ ...l, items });
    } else gym.save([...gym.log, { lift, ...set, ...(m.secs ? { secs: true as const } : {}) }]);
    sound.success(); setKept(`${lift}, ${n} ${m.secs ? "seconds" : n === 1 ? "rep" : "reps"}${kg ? ` at ${kg} kg` : ""}. In ${l ? "your workout" : "today's log"}.`);
  };
  const bad = (x: Rep) => r.notes.filter((k) => k.reps.includes(x.n)).map((k) => k.what), slow = r.slower !== null && r.slower >= 0.25 ? Math.round(r.slower * 100) : 0, out = end.off.sag + end.off.pike;
  return (
    <section className="fm-side">
      <dl className="fm-sum">{m.secs ? <><div><dt>In line</dt><dd><Big v={end.held} unit="s" /></dd></div><div><dt>Out of line</dt><dd><Big v={out} unit="s" /></dd></div></>
        : <><div><dt>Reps</dt><dd><Big v={reps.length} /></dd></div><div><dt>Nothing to fix</dt><dd><Big v={r.clean} /></dd></div><div><dt>Down</dt><dd>{r.down === null ? "–" : say(r.down)}</dd></div><div><dt>Up</dt><dd>{r.up === null ? "–" : say(r.up)}</dd></div></>}</dl>
      {r.notes.length > 0 ? <ul className="fm-list">{r.notes.map((k) => <li key={k.id}><b>{k.what}</b><em>{sayReps(k.reps, reps.length)}</em><span>{k.fix}</span></li>)}</ul>
        : <p>{m.secs ? (out > 2 ? `Your hips ${end.off.sag >= end.off.pike ? "sagged" : "were up high"} for ${out} seconds. Stop the set there next time, and build up from that.` : "You held one straight line the whole way.") : "None of the things it watches for turned up."}</p>}
      {slow > 0 && <p>Your last rep came up {slow}% slower than your quickest early one. That usually means you didn&apos;t have many left.</p>}
      {reps.length > 0 && <ol className="fm-reps" aria-label="Each rep at its far end">{reps.slice(0, 24).map((x) => <Still key={x.n} r={x} bad={bad(x)} />)}</ol>}
      {kept ? <p className="fm-kept" role="status"><Check aria-hidden /> {kept}</p> : <div className="fm-log">
        <label><span>Log it as</span><select className="fld" value={lift} onChange={(e) => setLift(e.target.value)}>{m.lifts.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label><span>kg</span><Num v={kg} set={setKg} label="Kilos on the bar" max={600} hint={last ? String(last) : "0"} /></label>
        <label><span>{m.secs ? "Seconds" : "Reps"}</span><Num v={n} set={setN} label={m.secs ? "Seconds held" : "Reps"} max={m.secs ? 3600 : 200} whole /></label>
        <button type="button" className="act go" disabled={!n || !gym.ready} onClick={keep}>Log this set</button>
      </div>}
      <button type="button" className="ft-link fm-again" onClick={again}><RotateCcw aria-hidden /> Clear this</button>
      <p className="k-note">{m.unseen}</p>
    </section>
  );
}
