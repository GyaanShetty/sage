"use client";

import { codeOf } from "@/core/fitness/pack";

/**
 * Reads the barcode in a picture. Phones with a reader of their own use it;
 * anywhere else a 1 MB one is fetched the first time.
 */
type Found = (from: HTMLVideoElement | ImageBitmap) => Promise<string | null>;
// Has to be the version installed. tests/pack.test.ts holds them together.
export const ZXING = "3.1.9";
interface Native { detect(s: CanvasImageSource): Promise<{ rawValue: string }[]> }
let made: Promise<Found> | null = null;
export const reader = (): Promise<Found> => (made ??= build().catch((e) => { made = null; throw e; }));

async function build(): Promise<Found> {
  const B = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Native; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector, want = ["ean_13", "ean_8", "upc_a"];
  if (B && (await B.getSupportedFormats().catch(() => [] as string[])).includes("ean_13")) { const d = new B({ formats: want }); return async (v) => { for (const f of await d.detect(v)) { const c = codeOf(f.rawValue); if (c) return c; } return null; }; }
  const z = await import("zxing-wasm/reader");
  await z.prepareZXingModule({ overrides: { locateFile: (p: string, d: string) => (p.endsWith(".wasm") ? `https://cdn.jsdelivr.net/npm/zxing-wasm@${ZXING}/dist/reader/${p}` : d + p) }, fireImmediately: true });
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  return async (v) => {
    const live = v instanceof HTMLVideoElement, w = live ? v.videoWidth : v.width, h = live ? v.videoHeight : v.height; if (!w || !h) return null;
    // From the camera only the framed middle matters. A photo is looked at whole.
    const sw = live ? w * 0.9 : w, sh = live ? h * 0.6 : h, by = Math.min(1, (live ? 1000 : 1800) / sw); c.width = Math.round(sw * by); c.height = Math.round(sh * by);
    g.drawImage(v, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    for (const r of await z.readBarcodes(g.getImageData(0, 0, c.width, c.height), { formats: ["EAN13", "EAN8", "UPCA"], tryHarder: true, maxNumberOfSymbols: 4 })) { const n = codeOf(r.text); if (n) return n; }
    return null;
  };
}

/** The back camera, looked at about eight times a second. A number counts once it has been read twice running. */
export class CodeCamera {
  private on = true; private stream: MediaStream | null = null; private was = "";
  constructor(private video: HTMLVideoElement, private got: (code: string) => void) {}
  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera here");
    const load = reader(); load.catch(() => {});
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (!this.on) { s.getTracks().forEach((t) => t.stop()); return; }
    this.stream = s; this.video.srcObject = s; await this.video.play(); const read = await load;
    const look = async () => { if (!this.on) return; const c = document.hidden ? null : await read(this.video).catch(() => null); if (!this.on) return; if (c && c === this.was) { this.got(c); return; } this.was = c ?? ""; setTimeout(() => void look(), 120); };
    void look();
  }
  /** Null when this camera has no light. */
  light(on: boolean): boolean { const t = this.stream?.getVideoTracks()[0], can = (t?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch; if (!t || !can) return false; void t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {}); return true; }
  get lit(): boolean { return !!(this.stream?.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch; }
  stop(): void { this.on = false; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }
}
