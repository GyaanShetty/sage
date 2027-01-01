"use client";

import { Reader, type Hand, type Pt, type Side } from "./read";

/**
 * The camera, and the tracker that finds hands in it.
 *
 * The tracker is about 11 MB and its model 8 MB, fetched the first time and
 * kept by the browser after that. The picture never leaves this page.
 */

// Has to be the version installed: the two halves of the library are one build. tests/hands.test.ts holds them together.
export const ENGINE = "0.10.35";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${ENGINE}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

interface Found { landmarks?: Pt[][]; handedness?: { categoryName: string }[][] }
interface Tracker { detectForVideo(v: HTMLVideoElement, t: number): Found }
let ready: Promise<Tracker> | null = null;
/** Made once and kept, so switching off and on again is instant. */
function tracker(): Promise<Tracker> {
  return (ready ??= (async () => {
    const { HandLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision"), files = await FilesetResolver.forVisionTasks(WASM);
    const make = (delegate: "GPU" | "CPU") => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5 });
    // Some machines won't lend their graphics chip. Slower is better than not at all.
    return (await make("GPU").catch(() => make("CPU"))) as unknown as Tracker;
  })().catch((e) => { ready = null; throw e; }));
}

export const whyNot = (e: unknown, what = "Hand tracking"): string => {
  const s = `${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? e}`;
  if (/NotAllowed|denied|Permission/i.test(s)) return "The camera is blocked. Allow it for this site in your browser, then try again.";
  if (/NotFound|no camera|Overconstrained/i.test(s)) return "No camera was found.";
  if (/NotReadable|in use|Could not start/i.test(s)) return "Another app is using the camera.";
  return `${what} didn't start: ${s.trim().slice(0, 90)}`;
};

export class HandCamera {
  private stream: MediaStream | null = null; private on = false; private seen = -1; private last = 0; private lone = 0; private reader = new Reader();
  constructor(private video: HTMLVideoElement, private say: (hands: Hand[], now: number) => void) {}

  /** `find` off shows the picture and looks for nothing in it. */
  async start({ facing = "user", find = true }: { facing?: "user" | "environment"; find?: boolean } = {}): Promise<void> {
    this.on = true;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera here");
    // Both at once: the model loads while the browser asks about the camera.
    const track = find ? tracker() : null; track?.catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    if (!this.on) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream; this.video.srcObject = stream;
    await this.video.play();
    if (!track) return;
    const t = await track;
    if (this.on) this.loop(t, facing === "user");
  }

  private loop(t: Tracker, mirror: boolean) {
    const v = this.video;
    const again = () => { if (this.on) { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(look); else requestAnimationFrame(look); } };
    const look = () => {
      if (!this.on) return;
      const now = performance.now(), idle = now - this.lone > 4000;
      // One look to a picture, and only a few a second while nobody is there.
      if (v.readyState >= 2 && v.currentTime !== this.seen && !document.hidden && now - this.last > (idle ? 140 : 24)) {
        this.seen = v.currentTime; this.last = now;
        let hands: Hand[] = [];
        try {
          const f = t.detectForVideo(v, now);
          hands = this.reader.read((f.landmarks ?? []).map((pts, i) => ({ pts, side: (f.handedness?.[i]?.[0]?.categoryName === "Left" ? "Left" : "Right") as Side })), v.videoWidth / Math.max(1, v.videoHeight), now, mirror);
        } catch { /* a bad picture; the next one is along in a moment */ }
        if (hands.length) this.lone = now;
        this.say(hands, now);
      }
      again();
    };
    this.lone = performance.now(); again();
  }

  stop(): void { this.on = false; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }
}
