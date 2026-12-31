"use client";

import { useEffect, useRef } from "react";
import { EASE_EVENT, isCalm } from "@/lib/ease";
import { desk } from "./engine";
import { useSound } from "./use-sound";

/**
 * What is playing, low notes on the left, set in type.
 *
 * It is the real thing, read off the desk. With nothing on it shows the slope
 * the noise would have, so moving the shade says something in silence too.
 */
const INK = " .·:-=+*cxoaXO0#%&8B@$", LOW = 35, HIGH = 14000;
const mixed = (x: number, y: number, t: number) => { let h = (x * 374761393 + y * 668265263 + t * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function Spectrum() {
  const box = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = box.current, g = c?.getContext("2d"); if (!c || !g) return;
    let w = 0, h = 0, cw = 8, ch = 14, cols = 0, rows = 0, raf = 0, last = 0, seen = true, was = "", still = 0; let bars = new Float32Array(0), bins = new Float32Array(0);
    const face = getComputedStyle(document.documentElement).getPropertyValue("--ff-mono").trim() || "monospace";
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1); w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
      const px = w < 620 ? 11 : 13; g.font = `500 ${px}px ${face}`; g.textBaseline = "top"; cw = g.measureText("0").width || px * 0.6; ch = px * 1.12; cols = Math.ceil(w / cw); rows = Math.floor(h / ch); bars = new Float32Array(cols); was = "";
    };
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw); if (!seen || document.hidden || t - last < 40) return; last = t;
      const { on, now, going, mix, volume } = useSound.getState(), a = (on || (going && now?.kind === "song")) && desk.ear ? desk.ear : null, calm = isCalm();
      if (a) { if (bins.length !== a.frequencyBinCount) bins = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(bins as Float32Array<ArrayBuffer>); }
      // Standing still costs nothing: only drawn again when the slope has moved.
      const key = a ? "" : `${mix.shade}`; if (!a && key === was && still > 26) return; still = !a && key === was ? still + 1 : 0; was = key;
      const step = a ? a.context.sampleRate / a.fftSize : 0, lift = -20 * Math.log10(Math.max(0.05, volume * volume * 1.6));
      for (let x = 0; x < cols; x++) {
        const u = x / (cols - 1), f0 = LOW * (HIGH / LOW) ** Math.max(0, u - 0.6 / cols), f1 = LOW * (HIGH / LOW) ** (u + 0.6 / cols); let v: number;
        if (a) { let m = -140; const from = Math.max(1, Math.floor(f0 / step)), to = Math.max(from, Math.ceil(f1 / step)); for (let i = from; i <= to && i < bins.length; i++) if (bins[i] > m) m = bins[i]; v = (Math.max(m, -140) + lift + 104) / 78; }
        else { const oct = u * Math.log2(HIGH / LOW), p = mix.shade * 3; v = 0.4 + p * 0.11 - oct * (p <= 2 ? p * 0.036 : 0.072 + (p - 2) * 0.05) + 0.012 * Math.sin(x * 1.7); }
        v = Math.min(1, Math.max(0, v)); bars[x] += (v - bars[x]) * (calm ? 1 : v > bars[x] ? 0.5 : 0.16);
      }
      g.clearRect(0, 0, w, h); const tall = Math.max(6, rows - Math.ceil((w < 620 ? 128 : 124) / ch)), tick = a && !calm ? Math.floor(t / 120) : 0, top = a ? 0.95 : 0.42;
      for (let r = 0; r < rows; r++) {
        // Rows counted up from the floor. Each is one string, so a frame is some thirty calls.
        let s = ""; for (let x = 0; x < cols; x++) { const over = bars[x] * tall - r; s += over <= 0 ? " " : INK[Math.min(INK.length - 1, Math.max(1, Math.floor(Math.min(1, over / 7) * (INK.length - 4) + mixed(x, r, tick) * 3.99)))]; }
        g.fillStyle = `rgb(242 242 240 / ${(top * (0.2 + 0.8 * Math.min(1, (r + 2) / (tall * 0.55)))).toFixed(3)})`; g.fillText(s, 0, h - (r + 1) * ch);
      }
    };
    size(); void document.fonts?.ready.then(size); raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); ro.observe(c); io.observe(c);
    const again = () => { was = ""; }; window.addEventListener(EASE_EVENT, again);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener(EASE_EVENT, again); };
  }, []);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); useSound.getState().set({ shade: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) }); };
  // The slider under it does the same from a keyboard.
  return <canvas ref={box} className="snd-spec" aria-hidden onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.buttons) at(e); }} />;
}
