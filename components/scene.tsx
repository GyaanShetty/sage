"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEnergy } from "@/components/reactor";
import { facing, toward, camera, type Project } from "@/lib/space";
import { sound } from "@/lib/sound";
import { useCanvas, type Frame } from "@/lib/use-canvas";
import "./scene.css";

export interface Shot extends Frame {
  at: Project;
  rgb: string;
  energy: number;
  yaw: number;
  /** What the pointer is over. */
  hot: string | null;
  /** Say where something is, so it can be pointed at. Later ones are nearer. */
  spot: (id: string, x: number, y: number, r: number) => void;
}

interface Props {
  /** What it is a picture of, for somebody who can't see it. */
  label: string;
  draw: (s: Shot) => void;
  onPick?: (id: string) => void;
  /** What to say about the thing pointed at. */
  tip?: (id: string) => { title: string; detail?: string } | null;
  pitch?: number;
  dist?: number;
  /** How many units have to fit across, and how many up. */
  wide?: number;
  tall?: number;
  /** Turns a minute when left alone. */
  idle?: number;
  /** Bring this point to the front. */
  face?: { x: number; z: number } | null;
  /** Where the middle of the room sits, as a share of the height. */
  level?: number;
  redraw?: unknown;
  className?: string;
  children?: ReactNode;
}

const FLAT = 1.35;

/**
 * A room you can turn.
 *
 * Drag it round, point at a thing in it, press the thing. It turns slowly by
 * itself when nobody is touching it, stops for anyone who has asked for less
 * motion, and never takes the scroll wheel. Whatever can be pressed in here can
 * also be reached in a list beside it: a picture is not a way in for everyone.
 */
export function Scene({ label, draw, onPick, tip, pitch = 0.42, dist = 3.4, wide = 2.6, tall = 2.1, idle = 0.6, face, level = 0.52, redraw, className, children }: Props) {
  const box = useRef<HTMLDivElement>(null), ref = useRef<HTMLCanvasElement>(null), note = useRef<HTMLDivElement>(null);
  const cam = useRef({ yaw: 0.4, pitch, push: 0, held: false, rest: 0, aim: null as number | null });
  const spots = useRef<{ id: string; x: number; y: number; r: number }[]>([]);
  const ptr = useRef({ x: -1, y: -1, from: 0, moved: 0, hot: null as string | null });
  const [hot, setHot] = useState<string | null>(null);
  const [turned, setTurned] = useState(0);
  const step = useEnergy(hot ? 0.5 : 0.12);

  useEffect(() => { if (face) cam.current.aim = facing(face.x, face.z); }, [face?.x, face?.z]); // eslint-disable-line react-hooks/exhaustive-deps

  useCanvas(ref, (f) => {
    const c = cam.current, { now, rgb } = step(f.dt);
    if (!c.held) {
      if (c.aim !== null) {
        const d = toward(c.yaw, c.aim);
        c.yaw = f.still ? c.aim : c.yaw + d * Math.min(1, f.dt * 3.2);
        if (Math.abs(d) < 0.004 || f.still) { c.aim = null; c.rest = 6; }
      } else {
        c.yaw += c.push * f.dt; c.push *= Math.max(0, 1 - f.dt * 2.6);
        c.rest = Math.max(0, c.rest - f.dt);
        if (!c.rest && !ptr.current.hot) c.yaw += (idle / 60) * Math.PI * 2 * f.dt;
      }
    }
    const at = camera({ yaw: c.yaw, pitch: c.pitch, dist }, f.w / 2, f.h * level, Math.min(f.w / wide, f.h / tall));
    spots.current = [];
    draw({ ...f, at, rgb, energy: now, yaw: c.yaw, hot: ptr.current.hot, spot: (id, x, y, r) => { spots.current.push({ id, x, y, r }); } });
    const p = ptr.current;
    let near: { id: string; x: number; y: number } | null = null;
    if (p.x >= 0 && !(c.held && p.moved > 5)) {
      // The last one drawn is on top. Within a few pixels is close enough for a hand.
      for (let i = spots.current.length - 1; i >= 0; i--) { const s = spots.current[i]; if (Math.hypot(s.x - p.x, s.y - p.y) <= s.r + 3) { near = s; break; } }
    }
    if ((near?.id ?? null) !== p.hot) { p.hot = near?.id ?? null; setHot(p.hot); if (p.hot) sound.tick(); }
    if (near && note.current) {
      const w = note.current.offsetWidth, x = Math.min(f.w - w - 6, Math.max(6, near.x + 14)), y = Math.max(6, near.y - 46);
      note.current.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }, { redraw: `${turned}|${hot}|${String(redraw)}` });

  const where = (e: { clientX: number; clientY: number }) => { const b = ref.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
  const said = hot && tip ? tip(hot) : null;

  return (
    <div ref={box} className={`scene${hot && onPick ? " hot" : ""} ${className ?? ""}`}>
      <canvas
        ref={ref} role="img" aria-label={label}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          [ptr.current.x, ptr.current.y] = where(e); ptr.current.moved = 0; ptr.current.from = performance.now();
          Object.assign(cam.current, { held: true, push: 0, aim: null });
        }}
        onPointerMove={(e) => {
          const [x, y] = where(e), p = ptr.current, c = cam.current;
          if (c.held) {
            const dx = x - p.x, dy = y - p.y, gap = Math.max(8, performance.now() - p.from);
            p.moved += Math.abs(dx) + Math.abs(dy); p.from = performance.now();
            c.yaw -= dx * 0.0075; c.pitch = Math.min(FLAT, Math.max(-0.15, c.pitch + dy * 0.005)); c.push = (-dx * 0.0075) / (gap / 1000);
            setTurned((n) => (n + 1) % 1000);
          }
          p.x = x; p.y = y;
        }}
        onPointerUp={(e) => {
          const c = cam.current, p = ptr.current;
          if (p.moved <= 6) { c.push = 0; const [x, y] = where(e); const s = [...spots.current].reverse().find((q) => Math.hypot(q.x - x, q.y - y) <= q.r + 6); if (s && onPick) { sound.blip(); onPick(s.id); } }
          c.push = Math.max(-4, Math.min(4, c.push)); c.held = false; c.rest = 4;
          if (e.pointerType === "touch") p.x = -1;
        }}
        onPointerCancel={() => { cam.current.held = false; ptr.current.x = -1; }}
        onPointerLeave={() => { if (!cam.current.held) ptr.current.x = -1; }}
      />
      <div ref={note} className="scene-tip" aria-hidden hidden={!said}>{said && <><b>{said.title}</b>{said.detail && <span>{said.detail}</span>}</>}</div>
      {children}
    </div>
  );
}
