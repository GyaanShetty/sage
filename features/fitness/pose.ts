"use client";

import { ENGINE } from "@/features/gestures/hands";
import type { Mark } from "@/core/fitness/form";

/**
 * The camera or a clip, and the tracker that finds a body in it.
 *
 * It's the same library the hands use, with a 9 MB model of its own that the
 * browser keeps after the first time. The picture never leaves this page.
 */
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${ENGINE}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
interface Tracker { detectForVideo(v: HTMLVideoElement, t: number): { landmarks?: Mark[][] } }
let ready: Promise<Tracker> | null = null, clock = 0;
function tracker(): Promise<Tracker> {
  return (ready ??= (async () => {
    const { PoseLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision"), files = await FilesetResolver.forVisionTasks(WASM);
    const make = (delegate: "GPU" | "CPU") => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    return (await make("GPU").catch(() => make("CPU"))) as unknown as Tracker;
  })().catch((e) => { ready = null; throw e; }));
}

export class PoseCamera {
  private on = false; private stream: MediaStream | null = null; private url = ""; private seen = -1; private timer = 0;
  /** `say` gets the points and the time they belong to, in milliseconds. `over` is for when a clip ends. */
  constructor(private video: HTMLVideoElement, private say: (pts: Mark[] | null, aspect: number, at: number) => void, private over: () => void = () => {}) {}

  async live(facing: "user" | "environment"): Promise<void> {
    this.on = true;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera here");
    const load = tracker(); load.catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    if (!this.on) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream; this.video.srcObject = stream; await this.video.play();
    const t = await load; if (this.on) this.loop(t, () => performance.now());
  }

  /** A clip you filmed. It's played from the start at its own speed. */
  async clip(file: File): Promise<void> {
    this.on = true; const load = tracker(), v = this.video; load.catch(() => {});
    this.url = URL.createObjectURL(file); v.srcObject = null; v.src = this.url; v.muted = true;
    await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error("This browser can't play that clip. Try an MP4.")); });
    const t = await load; if (!this.on) return;
    v.currentTime = 0; v.onended = () => { if (this.on) { this.on = false; this.over(); } };
    // The first look is the slow one, so it's had before anything moves.
    clock = Math.max(clock + 1, performance.now()); try { t.detectForVideo(v, clock); } catch { /* the next one will do */ }
    if (!this.on) return;
    await v.play(); this.loop(t, () => v.currentTime * 1000, true);
  }

  private loop(t: Tracker, at: () => number, slow = false) {
    let cost = 20; const v = this.video, again = () => { if (!this.on) return; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(look); else this.timer = requestAnimationFrame(look); };
    const look = () => {
      if (!this.on) return;
      if (v.readyState >= 2 && v.currentTime !== this.seen && !document.hidden) {
        this.seen = v.currentTime; const when = at();
        // The tracker wants a clock that only goes forwards, and a clip's starts over.
        clock = Math.max(clock + 1, performance.now());
        let pts: Mark[] | null = null; try { pts = t.detectForVideo(v, clock).landmarks?.[0] ?? null; } catch { /* a bad picture; the next one is along in a moment */ }
        this.say(pts, v.videoWidth / Math.max(1, v.videoHeight), when);
        // A clip can wait for a slow machine. Its own clock is the one that's read, so the speeds still come out right.
        if (slow) { cost += (performance.now() - clock - cost) * 0.3; const r = Math.max(0.5, Math.min(1, Math.round((45 / Math.max(1, cost)) * 4) / 4)); if (v.playbackRate !== r) v.playbackRate = r; }
      }
      again();
    };
    again();
  }

  stop(): void {
    this.on = false; cancelAnimationFrame(this.timer); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    this.video.onended = this.video.onloadeddata = this.video.onerror = null; this.video.pause(); this.video.srcObject = null;
    if (this.url) { URL.revokeObjectURL(this.url); this.url = ""; this.video.removeAttribute("src"); this.video.load(); }
  }
}
