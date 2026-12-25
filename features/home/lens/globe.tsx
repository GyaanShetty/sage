"use client";

/**
 * The Earth from just above it, lit from where the Sun actually is.
 *
 * Every dot is a real point on a coast or a border, day and night fall where they are
 * falling, and the marks are the earthquakes USGS has reported. It opens
 * facing home. Drag to turn it.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { COAST } from "@/lib/coastline";
import { ago } from "../bits";
import { useFeed } from "@/lib/feed";
import { clamp, ease, useCanvas } from "../use-canvas";

interface Quake { id: string; mag: number; place: string; lon: number; lat: number; at: number; url: string }
type V = [number, number, number];

const rad = Math.PI / 180;
const on = (lat: number, lon: number): V => [Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)];
const HOME = { lat: 12.97, lon: 77.59 };

/** Where the Sun is overhead. Good to about a degree, which is a third of a pixel here. */
export function sunPoint(d = new Date()): { lat: number; lon: number } {
  const day = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000;
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  const b = ((360 / 365) * (day - 81)) * rad;
  const drift = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  return { lat: 23.44 * Math.sin(b), lon: -(hours - 12 + drift / 60) * 15 };
}

export function GlobeLens() {
  const world = useFeed<{ quakes?: Quake[] }>("/api/gods-eye", { everyMs: 10 * 60_000 });
  const quakes = useMemo(() => [...(world.data?.quakes ?? [])].sort((a, b) => b.mag - a.mag).slice(0, 40), [world.data]);
  const coast = useMemo(() => {
    const out = new Float32Array((COAST.length / 2) * 3);
    for (let i = 0; i < COAST.length; i += 2) { const v = on(COAST[i + 1], COAST[i]); out.set(v, (i / 2) * 3); }
    return out;
  }, []);
  const lattice = useMemo(() => {
    const out: V[] = [];
    for (let lat = -80; lat <= 80; lat += 5) for (let lon = 0; lon < 360; lon += 5 / Math.max(0.2, Math.cos(lat * rad))) out.push(on(lat, lon));
    return out;
  }, []);
  const spin = useRef(HOME.lon + 8);
  const grab = useRef<number | null>(null);
  const [hover, setHover] = useState<{ q: Quake; x: number; y: number } | null>(null);
  const held = useRef<string | null>(null);
  const last = useRef(0);

  const ref = useCanvas(({ g, w, h, t, at, ink, still }) => {
    const narrow = w < 720;
    // Low and large, so the top of it is a horizon.
    const R = narrow ? w * 0.72 : Math.max(h * 0.86, w * 0.36);
    const cx = narrow ? w * 0.5 : w * 0.63, cy = (narrow ? h * 0.3 : h * 0.16) + R;
    const dt = Math.min(0.1, t - last.current); last.current = t;
    if (!still && grab.current === null) spin.current -= dt * 0.55;
    const tilt = -19 * rad, turn = spin.current * rad;
    const cT = Math.cos(tilt), sT = Math.sin(tilt), cS = Math.cos(turn), sS = Math.sin(turn);
    const see = (x: number, y: number, z: number): V => {
      const x1 = x * cS - z * sS, z1 = x * sS + z * cS;
      return [x1, y * cT - z1 * sT, y * sT + z1 * cT];
    };
    const steel = ink("steel"), pale = ink("ink"), deep = ink("steel-2"), sunk = ink("sunk"), amber = ink("amber");
    const born = ease(t / 1.4);

    // The air: a bright limb that fades on the night side.
    const s = sunPoint(); const S0 = on(s.lat, s.lon); const S = see(...S0);
    const halo = g.createRadialGradient(cx, cy, R * 0.985, cx, cy, R * 1.12);
    halo.addColorStop(0, steel); halo.addColorStop(1, "transparent");
    g.globalAlpha = 0.34 * born; g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 1.12, 0, 7); g.fill();
    g.globalAlpha = 1; g.fillStyle = sunk; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    const day = g.createRadialGradient(cx + S[0] * R * 0.8, cy - S[1] * R * 0.8, 0, cx + S[0] * R * 0.8, cy - S[1] * R * 0.8, R * 1.5);
    day.addColorStop(0, deep); day.addColorStop(1, "transparent");
    if (S[2] > -0.5) { g.globalAlpha = 0.34 * clamp(S[2] + 0.6) * born; g.fillStyle = day; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); }
    g.strokeStyle = steel; g.lineWidth = 1.2; g.globalAlpha = 0.65 * born; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();

    const lightAt = (v: V) => clamp((v[0] * S[0] + v[1] * S[1] + v[2] * S[2]) * 2.4 + 0.5);
    g.fillStyle = deep;
    for (const p of lattice) {
      const v = see(...p); if (v[2] < 0.02) continue;
      const y = cy - v[1] * R; if (y > h + 4) continue;
      g.globalAlpha = (0.1 + 0.42 * lightAt(v)) * born; g.fillRect(cx + v[0] * R, y, 1, 1);
    }
    g.fillStyle = pale;
    for (let i = 0; i < coast.length; i += 3) {
      const v = see(coast[i], coast[i + 1], coast[i + 2]); if (v[2] < 0) continue;
      const y = cy - v[1] * R; if (y > h + 4) continue;
      const l = lightAt(v), size = 1 + v[2] * 0.7;
      g.globalAlpha = (0.24 + 0.76 * l) * clamp(v[2] * 5) * born; g.fillRect(cx + v[0] * R, y, size, size);
    }

    let best: { q: Quake; x: number; y: number } | null = null, bestD = 18 * 18;
    for (const q of quakes) {
      const v = see(...on(q.lat, q.lon)); if (v[2] < 0.03) continue;
      const x = cx + v[0] * R, y = cy - v[1] * R; if (y > h + 10) continue;
      const r = 2 + Math.max(0, q.mag - 4) * 2.6;
      g.strokeStyle = amber; g.fillStyle = amber; g.lineWidth = 1;
      g.globalAlpha = 0.9 * born; g.fillRect(x - 1.5, y - 1.5, 3, 3);
      const pulse = still ? 0.6 : (t * 0.45 + (q.lat + 90) / 37) % 1;
      g.globalAlpha = 0.75 * (1 - pulse) * born; g.beginPath(); g.arc(x, y, r * (0.5 + pulse * 1.5), 0, 7); g.stroke();
      if (at) { const d = (at.x - x) ** 2 + (at.y - y) ** 2; if (d < bestD) { bestD = d; best = { q, x, y }; } }
    }
    const v = see(...on(HOME.lat, HOME.lon));
    if (v[2] > 0) {
      const x = cx + v[0] * R, y = cy - v[1] * R;
      g.globalAlpha = born; g.strokeStyle = pale; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y - 30); g.lineTo(x + 60, y - 30); g.stroke();
      g.fillStyle = pale; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
      g.font = "600 12px " + getComputedStyle(g.canvas).fontFamily; g.textAlign = "left"; g.fillText("Home", x + 28, y - 36);
    }
    const id = best?.q.id ?? null;
    if (id !== held.current) { held.current = id; const b = best; queueMicrotask(() => setHover(b)); }
  }, { fps: 40 });

  useEffect(() => {
    const el = ref.current; if (!el) return;
    const down = (e: PointerEvent) => { grab.current = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (grab.current !== null) { spin.current -= (e.clientX - grab.current) * 0.16; grab.current = e.clientX; } };
    const up = () => { grab.current = null; };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
    };
  }, [ref]);

  return (
    <>
      <canvas ref={ref} className="hl-canvas grab" role="img" aria-label={`The Earth, with ${quakes.length} recent earthquakes. The strongest was ${quakes[0] ? `magnitude ${quakes[0].mag}, ${quakes[0].place}` : "not reported yet"}.`} />
      {hover && (
        <div className="hl-tip" style={{ left: hover.x, top: hover.y }}>
          <b>Magnitude {hover.q.mag.toFixed(1)}</b><span>{hover.q.place}, {ago(new Date(hover.q.at).toISOString())}</span>
        </div>
      )}
    </>
  );
}
