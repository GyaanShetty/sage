"use client";

import { useEffect, useRef } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { settle, type Dot, type Web } from "@/core/brain";
import "./brain.css";

type Sim = ReturnType<typeof settle>;

/**
 * The notes as dots, and what joins them as lines.
 *
 * Point at one and only what it touches stays lit. It can be pulled about, and
 * it stops moving, and stops costing anything, once it has settled.
 */
export function WebView({ web, here, onOpen, quiet = false, label }: { web: Web; here?: string; onOpen: (d: Dot) => void; /** On a page that scrolls: the wheel and a swipe are the page's. */ quiet?: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), sim = useRef<Sim | null>(null), was = useRef(new Map<string, [number, number]>());
  const view = useRef({ x: 0, y: 0, k: 1, mine: false }), open = useRef(onOpen), wake = useRef<() => void>(() => {});
  open.current = onOpen;

  useEffect(() => {
    const el = canvas.current, c = el?.getContext("2d");
    if (!el || !c) return;
    const n = web.dots.length, s = (sim.current = settle(n, web.ties, web.dots.map((d) => d.weight + 1))), near = web.dots.map(() => new Set<number>());
    for (const [a, b] of web.ties) { near[a].add(b); near[b].add(a); }
    let kept = 0;
    web.dots.forEach((d, i) => { const p = was.current.get(d.id); if (p) { [s.x[i], s.y[i]] = p; kept++; } });
    if (n && kept > n * 0.8) s.heat = kept === n ? 0.25 : 0.5;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !kept) for (let i = 0; i < (still ? 320 : 60); i++) s.step();
    if (still) s.heat = 0;
    const css = getComputedStyle(el), ink = css.getPropertyValue("--ink").trim(), dim = css.getPropertyValue("--ink-3").trim(), faint = css.getPropertyValue("--muted").trim(), red = css.getPropertyValue("--arc").trim(), font = css.fontFamily;
    const size = web.dots.map((d) => 3 + Math.min(9, Math.sqrt(d.weight) * 2) + (d.what === "board" ? 1 : 0)), byWeight = web.dots.map((_, i) => i).sort((a, b) => web.dots[b].weight - web.dots[a].weight);
    let w = 0, h = 0, hover = -1, raf = 0, drag: { id: number; x: number; y: number; i: number; far: boolean } | null = null, shade = 0;
    const v = view.current;
    if (web.dots.some((d) => d.id === here)) v.mine = false;

    const fit = (soft: boolean) => {
      if (!n || !w) return;
      let a = Infinity, b = Infinity, p = -Infinity, q = -Infinity;
      for (let i = 0; i < n; i++) { a = Math.min(a, s.x[i]); b = Math.min(b, s.y[i]); p = Math.max(p, s.x[i]); q = Math.max(q, s.y[i]); }
      const pad = Math.min(70, w * 0.12), k = Math.min(1.7, Math.min((w - pad * 2) / Math.max(60, p - a), (h - 76) / Math.max(60, q - b))), tx = w / 2 - ((a + p) / 2) * k, ty = (h - 12) / 2 - ((b + q) / 2) * k, f = soft ? 0.14 : 1;
      v.k += (k - v.k) * f; v.x += (tx - v.x) * f; v.y += (ty - v.y) * f;
    };
    const paint = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      const lit = hover >= 0 ? near[hover] : null, X = (i: number) => s.x[i] * v.k + v.x, Y = (i: number) => s.y[i] * v.k + v.y, thin = Math.max(0.35, Math.min(1, v.k));
      for (const [a, b] of web.ties) {
        const on = hover === a || hover === b;
        c.globalAlpha = on ? 0.9 : 0.36 * (1 - shade * 0.75); c.strokeStyle = on ? ink : faint; c.lineWidth = on ? 1.4 : 1;
        c.beginPath(); c.moveTo(X(a), Y(a)); c.lineTo(X(b), Y(b)); c.stroke();
      }
      for (let i = 0; i < n; i++) {
        const d = web.dots[i], r = size[i] * Math.max(0.7, thin), me = d.id === here, on = i === hover || lit?.has(i);
        c.globalAlpha = on || me ? 1 : 1 - shade * 0.72; c.fillStyle = c.strokeStyle = me ? red : on ? ink : d.what === "tag" || d.what === "day" ? faint : dim; c.lineWidth = 1.4;
        c.beginPath();
        if (d.what === "board") { c.rect(X(i) - r, Y(i) - r * 0.8, r * 2, r * 1.6); c.fill(); }
        else if (d.what === "missing") { c.setLineDash([2.5, 2.5]); c.arc(X(i), Y(i), r, 0, 7); c.stroke(); c.setLineDash([]); }
        else if (d.what === "tag") { c.arc(X(i), Y(i), Math.max(2, r * 0.66), 0, 7); c.fill(); }
        else { c.arc(X(i), Y(i), r, 0, 7); c.fill(); }
      }
      // Names where there is room for them, the best joined first.
      const put: [number, number, number, number][] = [], most = Math.max(6, Math.round((w * h) / 15_000) * Math.max(1, v.k));
      c.font = `400 12px ${font}`; c.textAlign = "center"; c.textBaseline = "top";
      const order = hover >= 0 ? [hover, ...near[hover], ...byWeight] : byWeight; let done = 0;
      for (const i of order) {
        const on = i === hover || lit?.has(i), d = web.dots[i];
        if (!on && (done >= most || (hover >= 0 && shade > 0.5))) continue;
        const t = d.label.length > 26 ? `${d.label.slice(0, 25)}…` : d.label, tw = c.measureText(t).width, x = Math.max(tw / 2 + 4, Math.min(w - tw / 2 - 4, X(i))), y = Y(i) + size[i] * Math.max(0.7, thin) + 5;
        if (y > h || y < -20 || X(i) < -20 || X(i) > w + 20 || put.some(([a, b, p, q]) => x - tw / 2 < p && x + tw / 2 > a && y < q && y + 14 > b)) continue;
        put.push([x - tw / 2 - 5, y - 2, x + tw / 2 + 5, y + 16]); done++;
        c.globalAlpha = 1; c.fillStyle = d.id === here || on ? ink : dim; c.fillText(t, x, y);
      }
      c.globalAlpha = 1;
    };
    const frame = () => {
      raf = 0;
      if (s.heat > 0.004 && !document.hidden) { s.step(); if (s.heat > 0.3) s.step(); if (!v.mine) fit(true); }
      const want = hover >= 0 ? 1 : 0; shade = still ? want : shade + (want - shade) * 0.24; if (Math.abs(want - shade) < 0.02) shade = want;
      paint();
      if (s.heat > 0.004 || shade !== want || drag) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    wake.current = go;
    const ro = new ResizeObserver(() => {
      w = el.clientWidth; h = el.clientHeight; const dpr = Math.min(2, devicePixelRatio || 1);
      el.width = w * dpr; el.height = h * dpr; if (!v.mine) fit(false); go();
    });
    ro.observe(el);

    const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(), z = r.width / (w || 1); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z] as const; };
    const find = (px: number, py: number, slack: number) => { let best = -1, bd = Infinity; for (let i = 0; i < n; i++) { const d = Math.hypot(s.x[i] * v.k + v.x - px, s.y[i] * v.k + v.y - py) - size[i]; if (d < slack && d < bd) { bd = d; best = i; } } return best; };
    const down = (e: PointerEvent) => {
      if (drag || e.button) return;
      const [x, y] = at(e), i = find(x, y, e.pointerType === "touch" ? 20 : 8);
      if (i < 0 && quiet && e.pointerType === "touch") return;
      drag = { id: e.pointerId, x, y, i, far: false }; if (i >= 0) hover = i;
      el.setPointerCapture(e.pointerId); go();
    };
    const move = (e: PointerEvent) => {
      const [x, y] = at(e);
      if (!drag) { const i = find(x, y, 8); if (i !== hover) { hover = i; el.style.cursor = i >= 0 ? "pointer" : "grab"; go(); } return; }
      if (drag.id !== e.pointerId) return;
      if (!drag.far && Math.hypot(x - drag.x, y - drag.y) < 5) return;
      drag.far = true; v.mine = true;
      if (drag.i >= 0) { s.hold = drag.i; s.x[drag.i] = (x - v.x) / v.k; s.y[drag.i] = (y - v.y) / v.k; if (!still) s.heat = Math.max(s.heat, 0.3); }
      else { v.x += x - drag.x; v.y += y - drag.y; drag.x = x; drag.y = y; }
    };
    const up = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return;
      const d = drag; drag = null; s.hold = -1; if (e.pointerType === "touch") hover = -1; go();
      if (e.type === "pointerup" && !d.far && d.i >= 0) open.current(web.dots[d.i]);
    };
    const leave = () => { if (!drag && hover >= 0) { hover = -1; go(); } };
    const wheel = (e: WheelEvent) => {
      if (quiet && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault(); const [x, y] = at(e), k = Math.max(0.15, Math.min(4, v.k * Math.exp(-e.deltaY / (e.ctrlKey ? 120 : 500))));
      v.x = x - ((x - v.x) / v.k) * k; v.y = y - ((y - v.y) / v.k) * k; v.k = k; v.mine = true; go();
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("pointerleave", leave); el.addEventListener("wheel", wheel, { passive: false });
    const places = was.current;
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); web.dots.forEach((d, i) => places.set(d.id, [s.x[i], s.y[i]]));
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("pointerleave", leave); el.removeEventListener("wheel", wheel);
    };
  }, [web, here, quiet]);

  const zoom = (by: number) => { const v = view.current, el = canvas.current!; const k = Math.max(0.15, Math.min(4, v.k * by)), x = el.clientWidth / 2, y = el.clientHeight / 2; v.x = x - ((x - v.x) / v.k) * k; v.y = y - ((y - v.y) / v.k) * k; v.k = k; v.mine = true; wake.current(); };
  return (
    <div className={`bn-web${quiet ? " quiet" : ""}`}>
      <canvas ref={canvas} role="img" aria-label={label} />
      <div className="bn-zoom"><button onClick={() => zoom(1.3)} aria-label="Closer"><Plus aria-hidden /></button><button onClick={() => zoom(1 / 1.3)} aria-label="Further"><Minus aria-hidden /></button><button onClick={() => { view.current.mine = false; if (sim.current) sim.current.heat = Math.max(sim.current.heat, 0.12); wake.current(); }} aria-label="All of it"><Maximize2 aria-hidden /></button></div>
    </div>
  );
}
