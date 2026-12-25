"use client";

/**
 * The weather, drawn as weather.
 *
 * Clouds from noise, printed in four inks with an ordered dither the way an
 * old screen would. How much of the sky they fill is how much cloud there is,
 * they move at the speed of the wind, rain falls when it is raining, and it
 * goes dark when it is dark.
 */

import { useMemo, useRef } from "react";
import { hash01 } from "@/core/home/ontology";
import { clamp, useCanvas } from "./use-canvas";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

const lattice = new Float32Array(64 * 64).map((_, i) => hash01(`s${i}`));
const noise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const p = (a: number, b: number) => lattice[((b & 63) << 6) + (a & 63)];
  return (p(xi, yi) * (1 - u) + p(xi + 1, yi) * u) * (1 - v) + (p(xi, yi + 1) * (1 - u) + p(xi + 1, yi + 1) * u) * v;
};
const clouds = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08;

/** WMO weather codes, as a share of the sky. */
export const coverOf = (code: number) => (code <= 0 ? 0.2 : code === 1 ? 0.34 : code === 2 ? 0.52 : code <= 48 ? 0.72 : 0.8);
export const wetOf = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;

const CELL = 3;

export function Sky({ code, wind, night }: { code: number; wind: number; night: boolean }) {
  const cover = coverOf(code), wet = wetOf(code);
  const rgb = useRef<Map<string, [number, number, number]>>(new Map());
  const sheet = useRef<HTMLCanvasElement | null>(null);
  const inks = useMemo(() => (night ? ["night", "sky-2", "moonlit", "sky"] : ["sky-2", "sky", "cloud", "ink"]), [night]);

  const ref = useCanvas(({ g, w, h, t, ink, still }) => {
    const cw = Math.ceil(w / CELL), ch = Math.ceil(h / CELL);
    const c = (sheet.current ??= document.createElement("canvas"));
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const s = c.getContext("2d")!;
    const hex = (name: string) => {
      let v = rgb.current.get(name);
      if (!v) { const n = parseInt(ink(name).slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; rgb.current.set(name, v); }
      return v;
    };
    const pal = inks.map(hex);
    const img = s.createImageData(cw, ch);
    const drift = still ? 0 : t * (0.012 + wind * 0.0016);
    const k = 5.2 / Math.max(cw, ch * 0.9);
    for (let y = 0; y < ch; y++) {
      const fy = y / ch;
      for (let x = 0; x < cw; x++) {
        // Two readings a little apart: the difference is which side the light is on.
        const n = clouds(x * k + drift, y * k * 1.5);
        const lit = clouds(x * k + drift - 0.16, y * k * 1.5 - 0.2);
        const body = clamp((n - (0.72 - cover * 0.42) + (fy - 0.45) * 0.16) * 5.5);
        const light = clamp(0.5 + (n - lit) * 4.2);
        const base = 0.35 + fy * 0.75;
        const v = body > 0.02 ? base * (1 - body) + (1.15 + light * 1.75) * body : base;
        const d = BAYER[(y & 3) * 4 + (x & 3)];
        const q = Math.min(3, Math.max(0, Math.floor(v + d)));
        const i = (y * cw + x) * 4;
        img.data[i] = pal[q][0]; img.data[i + 1] = pal[q][1]; img.data[i + 2] = pal[q][2]; img.data[i + 3] = 255;
      }
    }
    s.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(c, 0, 0, cw * CELL, ch * CELL);
    if (wet) {
      g.strokeStyle = ink("ink"); g.lineWidth = 1; g.globalAlpha = 0.34; g.beginPath();
      for (let i = 0; i < w / 5; i++) {
        const x = hash01(`x${i}`) * (w + 40), v = 240 + hash01(`v${i}`) * 160;
        const y = ((still ? 0 : t * v) + hash01(`y${i}`) * h) % (h + 20);
        g.moveTo(x - y * 0.12, y - 14); g.lineTo(x - y * 0.12 - 1.6, y);
      }
      g.stroke();
    }
  }, { fps: 12 });
  return <canvas ref={ref} className="sk" aria-hidden />;
}
