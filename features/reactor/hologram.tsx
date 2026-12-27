"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useEnergy } from "@/components/reactor";
import { useShellStore } from "@/features/shell/store";
import { COAST } from "@/lib/coastline";
import { TZ, tzDay } from "@/lib/config";
import { sound } from "@/lib/sound";
import { useCanvas } from "@/lib/use-canvas";
import { arc, dashes, glow, ink, TAU, ticks } from "./draw";
import { useTelemetry } from "./use-telemetry";
import "./hologram.css";

/**
 * The day, as an object.
 *
 * The world in the middle, the open tasks and today's habits in orbit round
 * it, four gauges round that, and the twenty-four hours on the outside with
 * the calendar on them. Nothing here is set dressing: every dot is a task or a
 * habit, every arc is a share of something, and each quarter opens the page it
 * is about.
 */

interface Task { id: string; title: string; status: string; dueAt: string | null }
interface Event { id?: string; summary: string; start: string; allDay?: boolean }

const RAD = Math.PI / 180;
const HOME = { lat: 12.97, lon: 77.59 };

/** Unit vectors for the coast, worked out once. */
const LAND = (() => {
  const out = new Float32Array((COAST.length / 2) * 3);
  for (let i = 0, j = 0; i < COAST.length; i += 2) {
    const lon = COAST[i] * RAD, lat = COAST[i + 1] * RAD;
    out[j++] = Math.cos(lat) * Math.sin(lon); out[j++] = Math.sin(lat); out[j++] = Math.cos(lat) * Math.cos(lon);
  }
  return out;
})();

const hourOf = (d: Date) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d).split(":").map(Number);
  return (h % 24) + m / 60;
};
/** Midnight at the top, clockwise. */
const onDay = (h: number) => (h / 24) * TAU - Math.PI / 2;

const until = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 60) return `in ${m} min`;
  if (m < 48 * 60) return `in ${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim();
  return `in ${Math.round(m / 1440)} days`;
};
const pct = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

interface Quarter { key: string; label: string; href: string; value: string; share: number | null; late?: boolean; lines: { a: string; b?: string; tone?: "up" | "down" }[] }

export function Hologram({ tasks, events }: { tasks: Task[]; events: Event[] | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const open = useShellStore((s) => s.setCoreOpen);
  const tel = useTelemetry(true);
  const [hot, setHot] = useState<number | null>(null);
  const step = useEnergy(hot === null ? 0.05 : 0.4);
  const spin = useRef({ yaw: -HOME.lon * RAD, by: 0, grab: null as number | null, tilt: 0.3 });
  const heat = useRef([0, 0, 0, 0]);
  const fill = useRef([0, 0, 0, 0]);
  const [minute, setMinute] = useState(0);
  useEffect(() => { setMinute(Date.now()); const id = setInterval(() => setMinute(Date.now()), 30_000); return () => clearInterval(id); }, []);

  const live = useMemo(() => tasks.filter((t) => t.status !== "done"), [tasks]);
  const today = useMemo(() => {
    const day = tzDay();
    return (events ?? []).filter((e) => !e.allDay && tzDay(e.start) === day).map((e) => hourOf(new Date(e.start)));
  }, [events]);

  const quarters = useMemo<Quarter[]>(() => {
    const now = minute || 0;
    const late = live.filter((t) => t.dueAt && Date.parse(t.dueAt) < now);
    const next = [
      ...(events ?? []).filter((e) => !e.allDay).map((e) => ({ what: e.summary, at: Date.parse(e.start) })),
      ...live.filter((t) => t.dueAt).map((t) => ({ what: t.title, at: Date.parse(t.dueAt!) })),
    ].filter((x) => now && x.at > now).sort((a, b) => a.at - b.at)[0];
    const done = tel.habits.filter((h) => h.today).length;
    const left = tel.habits.filter((h) => !h.today);
    const up = tel.overview?.gainers[0], down = tel.overview?.losers[0];
    const wait = tel.settled ? "no answer" : "reading";
    return [
      {
        key: "tasks", label: "Tasks", href: "/workspace", share: tel.gauges.tasks, late: late.length > 0,
        value: late.length ? `${late.length} late` : live.length ? `${live.length} open` : "Clear",
        lines: [...late.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!)).slice(0, 1).map((t) => ({ a: t.title, b: "late", tone: "down" as const })), ...(next ? [{ a: next.what, b: until(next.at - now) }] : [{ a: "Nothing booked ahead" }])],
      },
      {
        key: "habits", label: "Habits", href: "/habits", share: tel.gauges.habits,
        value: tel.habits.length ? `${done} of ${tel.habits.length}` : tel.settled ? "None yet" : wait,
        lines: left.length ? left.slice(0, 2).map((h) => ({ a: h.name, b: h.streak ? `${h.streak} ${h.unit}s` : "to do" })) : tel.habits.length ? [{ a: "All done today" }] : [],
      },
      {
        key: "nse", label: "NSE rising", href: "/crowler", share: tel.gauges.breadth,
        value: tel.gauges.breadth === null ? wait : `${Math.round(tel.gauges.breadth * 100)}%`,
        lines: [...(up ? [{ a: up.symbol, b: pct(up.changePct), tone: "up" as const }] : []), ...(down ? [{ a: down.symbol, b: pct(down.changePct), tone: "down" as const }] : [])],
      },
      {
        key: "budget", label: "Budget used", href: "/budget", share: tel.gauges.budget, late: tel.gauges.budget === 1,
        value: tel.gauges.budget === null ? (tel.settled ? "No plan" : wait) : `${Math.round(tel.gauges.budget * 100)}%`,
        lines: [
          ...(tel.readings["/budget"] ? [{ a: tel.readings["/budget"].value }] : [{ a: "Set a monthly budget" }]),
          ...(tel.readings["/exam"] ? [{ a: "Next exam", b: tel.readings["/exam"].value }] : []),
        ],
      },
    ];
  }, [live, events, tel, minute]);

  useCanvas(canvas, ({ ctx, w, h, t, dt, still, font }) => {
    const { now: energy, rgb } = step(dt);
    const cx = w / 2, cy = h / 2, half = Math.min(w, h) / 2;
    const day = half * 0.86, gauge = half * 0.715, R = half * 0.5;
    const s = spin.current;
    if (s.grab === null && !still) { s.yaw += (0.07 + energy * 0.5) * dt + s.by; s.by *= 0.95; }
    const cosY = Math.cos(s.yaw), sinY = Math.sin(s.yaw), cosT = Math.cos(s.tilt), sinT = Math.sin(s.tilt);

    // Turned about its axis, then the axis leaned toward you.
    const turn = (x: number, y: number, z: number): [number, number, number] => {
      const x1 = x * cosY + z * sinY, z1 = -x * sinY + z * cosY;
      return [x1, y * cosT - z1 * sinT, y * sinT + z1 * cosT];
    };

    glow(ctx, cx, cy, R * 1.5, rgb, 0.13 + energy * 0.12);

    // Parallels and meridians, only the near half.
    ctx.lineWidth = 1;
    for (let line = 0; line < 14; line++) {
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k <= 60; k++) {
        const a = (k / 60) * TAU;
        const lat = line < 5 ? (line - 2) * 30 * RAD : a, lon = line < 5 ? a : (line - 5) * 20 * RAD;
        const [x, y, z] = turn(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
        if (z < 0) { pen = false; continue; }
        const px = cx + x * R, py = cy - y * R;
        if (pen) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        pen = true;
      }
      ctx.strokeStyle = ink(rgb, 0.1);
      ctx.stroke();
    }
    // The coast. In four steps of brightness, because setting a fill style six
    // thousand times a frame is most of what drawing it costs.
    const near: number[][] = [[], [], [], []];
    for (let i = 0; i < LAND.length; i += 3) {
      const [x, y, z] = turn(LAND[i], LAND[i + 1], LAND[i + 2]);
      if (z > 0.02) near[Math.min(3, (z * 4) | 0)].push(cx + x * R, cy - y * R);
    }
    near.forEach((pts, i) => {
      ctx.fillStyle = ink(rgb, 0.22 + i * 0.22);
      for (let k = 0; k < pts.length; k += 2) ctx.fillRect(pts[k] - 0.6, pts[k + 1] - 0.6, 1.3, 1.3);
    });
    arc(ctx, cx, cy, R, 0, TAU, 1, ink(rgb, 0.32));

    // Home.
    const [hx, hy, hz] = turn(Math.cos(HOME.lat * RAD) * Math.sin(HOME.lon * RAD), Math.sin(HOME.lat * RAD), Math.cos(HOME.lat * RAD) * Math.cos(HOME.lon * RAD));
    if (hz > 0) {
      const px = cx + hx * R, py = cy - hy * R, pulse = (t * 0.7) % 1;
      arc(ctx, px, py, 3 + pulse * 13, 0, TAU, 1, ink(rgb, (1 - pulse) * hz));
      ctx.fillStyle = ink("255 255 255", 0.5 + hz * 0.5);
      ctx.beginPath(); ctx.arc(px, py, 2.4, 0, TAU); ctx.fill();
    }

    // Two orbits. One carries the open tasks, one today's habits.
    const orbit = (lean: number, node: number, r: number, speed: number, bodies: { style: string; big?: boolean }[]) => {
      const place = (a: number): [number, number, number] => {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y1 = z * Math.sin(lean), z1 = z * Math.cos(lean);
        return [cx + x * Math.cos(node) - y1 * Math.sin(node), cy + x * Math.sin(node) + y1 * Math.cos(node), z1];
      };
      for (const front of [false, true]) {
        ctx.beginPath();
        let pen = false;
        for (let k = 0; k <= 90; k++) {
          const [x, y, z] = place((k / 90) * TAU);
          if (z > 0 !== front || (!front && Math.hypot(x - cx, y - cy) < R)) { pen = false; continue; }
          if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          pen = true;
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = ink(rgb, front ? 0.4 : 0.14);
        ctx.stroke();
      }
      bodies.forEach((b, i) => {
        const [x, y, z] = place((i / Math.max(1, bodies.length)) * TAU + t * speed);
        if (z < 0 && Math.hypot(x - cx, y - cy) < R) return;
        const size = (b.big ? 4 : 2.8) * (0.8 + (z / r) * 0.35);
        ctx.globalAlpha = z < 0 ? 0.45 : 1;
        ctx.fillStyle = b.style;
        ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      });
    };
    const clock = Date.now();
    orbit(1.2, -0.42, R * 1.2, 0.16 + energy * 0.5, live.slice(0, 24).map((x) => {
      const late = x.dueAt && Date.parse(x.dueAt) < clock;
      return { style: late ? "#e5484d" : ink(rgb, 1), big: !!late };
    }));
    orbit(1.32, 0.52, R * 1.27, -0.12 - energy * 0.4, tel.habits.map((x) => ({ style: x.today ? "#ffffff" : ink(rgb, 0.45), big: x.today })));

    // Four gauges, one to a quarter, each opening from the side it is named on.
    quarters.forEach((q, i) => {
      heat.current[i] += ((hot === i ? 1 : 0) - heat.current[i]) * Math.min(1, dt * 9 + (still ? 1 : 0));
      fill.current[i] += ((q.share ?? 0) - fill.current[i]) * Math.min(1, dt * 2.6 + (still ? 1 : 0));
      // Order is tasks top left, habits top right, NSE bottom left, budget bottom right.
      const mid = [225, 315, 135, 45][i] * RAD, n = 26, span = 76 * RAD, each = span / n;
      const dir = i === 0 || i === 3 ? 1 : -1;
      const lit = Math.round(fill.current[i] * n), warm = heat.current[i];
      for (let k = 0; k < n; k++) {
        const from = mid + dir * (-span / 2 + k * each), a = Math.min(from, from + dir * each * 0.62), b = Math.max(from, from + dir * each * 0.62);
        arc(ctx, cx, cy, gauge + warm * 3, a, b, half * 0.042, k < lit ? (q.late ? "#e5484d" : ink(rgb, 0.78 + warm * 0.22)) : ink("255 255 255", 0.075 + warm * 0.07));
      }
    });
    dashes(ctx, cx, cy, gauge - half * 0.045, [[0, 0.12], [0.2, 0.23], [0.5, 0.66], [0.72, 0.74]], t * (0.2 + energy), 1, ink(rgb, 0.5));
    dashes(ctx, cx, cy, gauge + half * 0.045, [[0.1, 0.18], [0.6, 0.64]], -t * (0.15 + energy * 0.8), 1.5, ink(rgb, 0.42));

    // The day: gone, to come, booked.
    const hour = hourOf(new Date(clock));
    arc(ctx, cx, cy, day, 0, TAU, 1, ink("255 255 255", 0.12));
    arc(ctx, cx, cy, day, onDay(0), onDay(hour), 2, ink(rgb, 0.7));
    ticks(ctx, cx, cy, day + 3, 96, half * 0.014, "255 255 255", onDay(hour), 0.13, 0.75);
    ctx.font = `${Math.max(10, half * 0.036)}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let k = 0; k < 24; k += 3) {
      ctx.fillStyle = ink("255 255 255", k % 6 ? 0.42 : 0.72);
      ctx.fillText(String(k).padStart(2, "0"), cx + Math.cos(onDay(k)) * (day + half * 0.078), cy + Math.sin(onDay(k)) * (day + half * 0.078));
    }
    for (const at of today) {
      arc(ctx, cx, cy, day - 6, onDay(at), onDay(Math.min(24, at + 1)), 5, at < hour ? ink(rgb, 0.35) : ink("255 255 255", 0.92));
    }
    const a = onDay(hour);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (gauge + half * 0.06), cy + Math.sin(a) * (gauge + half * 0.06)); ctx.lineTo(cx + Math.cos(a) * (day + 5), cy + Math.sin(a) * (day + 5));
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.stroke();
    glow(ctx, cx + Math.cos(a) * day, cy + Math.sin(a) * day, 12, rgb, 0.9);

    // A line from each quarter to the words about it, where there is room.
    const b = box.current;
    if (b && w > 620) {
      const at = b.getBoundingClientRect();
      b.querySelectorAll<HTMLElement>(".holo-q").forEach((el, i) => {
        const r = el.getBoundingClientRect(), left = i % 2 === 0, top = i < 2;
        const scale = b.clientWidth / (at.width || 1);
        const x0 = ((left ? r.right : r.left) - at.left) * scale, y0 = ((top ? r.top + 13 : r.bottom - 13) - at.top) * scale;
        const m = [225, 315, 135, 45][i] * RAD, x1 = cx + Math.cos(m) * (gauge + half * 0.07), y1 = cy + Math.sin(m) * (gauge + half * 0.07);
        const elbow = left ? Math.max(x0 + 8, Math.min(x1 - 6, x0 + 34)) : Math.min(x0 - 8, Math.max(x1 + 6, x0 - 34));
        const warm = heat.current[i];
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(elbow, y0); ctx.lineTo(x1, y1);
        ctx.lineWidth = 1; ctx.strokeStyle = ink(rgb, 0.3 + warm * 0.6); ctx.stroke();
        ctx.fillStyle = ink(rgb, 0.8); ctx.fillRect(x1 - 2, y1 - 2, 4, 4);
      });
    }
  }, { fps: 45, redraw: quarters });

  return (
    <div className="holo" ref={box}>
      <canvas ref={canvas} className="holo-cv" aria-hidden />
      <button
        className="holo-eye" aria-label="Open the Core" title="Everything (⌘K)"
        onPointerDown={(e) => { spin.current.grab = e.clientX; spin.current.by = 0; }}
        onPointerMove={(e) => {
          const s = spin.current;
          if (s.grab === null) return;
          if (Math.abs(e.clientX - s.grab) < 4 && !s.by) return;
          if (!s.by) e.currentTarget.setPointerCapture(e.pointerId);
          s.by = (e.clientX - s.grab) * 0.006; s.yaw += s.by; s.grab = e.clientX;
        }}
        onPointerUp={(e) => { e.currentTarget.dataset.spun = spin.current.by ? "1" : ""; spin.current.grab = null; }}
        onPointerCancel={() => { spin.current.grab = null; }}
        onClick={(e) => { if (e.currentTarget.dataset.spun) { e.currentTarget.dataset.spun = ""; return; } sound.tick(); open(true); }}
      />
      {quarters.map((q, i) => (
        <Link
          key={q.key} href={q.href} className={`holo-q${q.late ? " late" : ""}`}
          onPointerEnter={() => { setHot(i); sound.hover(); }} onPointerLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}
        >
          <span className="holo-l">{q.label}</span>
          <b>{q.value}</b>
          {q.lines.map((l) => <span key={l.a} className="holo-r"><span>{l.a}</span>{l.b && <em className={l.tone}>{l.b}</em>}</span>)}
        </Link>
      ))}
    </div>
  );
}
