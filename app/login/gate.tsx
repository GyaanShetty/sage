"use client";

import { useEffect, useRef } from "react";
import { APP_NAME } from "@/lib/config";
import { plateSrc } from "@/components/plates";
import { clamp, easeBoth, easeIn, easeOut, meridian, mix } from "@/features/earth/dive";
import { useScene } from "@/features/earth/use-scene";
import { MARK_PATH } from "@/features/earth/mark-shape";

export const OPEN_MS = 1250;

/**
 * The way in.
 *
 * The planet from the night side with the sun behind it, and the mark poured
 * round it in metal. Each letter typed brings the sun a little nearer the
 * edge. The right word and it comes up, the mark opens past you, and the fall
 * towards the ground is the one Home catches.
 */
export function Gate({ typed, busy, bad, open }: { typed: number; busy: boolean; bad: boolean; open: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const s = useRef({ typed, busy, bad, open, dawn: 0, heat: 0, no: 0, at: -1, px: 0, py: 0, ex: 0, ey: 0 });
  Object.assign(s.current, { typed, busy, open });
  useEffect(() => { s.current.heat = Math.min(1, s.current.heat + 0.5); }, [typed]);
  useEffect(() => { s.current.bad = bad; if (bad) s.current.no = 1; }, [bad]);
  useEffect(() => {
    const go = (e: PointerEvent) => { s.current.px = (e.clientX / innerWidth) * 2 - 1; s.current.py = (e.clientY / innerHeight) * 2 - 1; };
    window.addEventListener("pointermove", go, { passive: true });
    return () => window.removeEventListener("pointermove", go);
  }, []);

  const lon = meridian();
  const ok = useScene(cv, ({ scene, w, h, dpr, t, dt, still }) => {
    const l = s.current;
    l.dawn += (Math.min(1, l.typed / 14) * 0.7 + (l.busy ? 0.2 : 0) - l.dawn) * Math.min(1, dt * 2.6);
    l.heat *= Math.exp(-dt * 2.2); l.no *= Math.exp(-dt * 2.6);
    l.ex += (l.px - l.ex) * Math.min(1, dt * 4); l.ey += (l.py - l.ey) * Math.min(1, dt * 4);
    if (l.open && l.at < 0) l.at = t;
    const gone = l.at < 0 ? 0 : clamp((t - l.at) / (OPEN_MS / 1000)), fall = easeIn(gone), up = easeBoth(gone * 1.25);
    const tall = h > w, R = tall ? w * 0.37 : Math.min(w * 0.2, h * 0.3), x = w / 2, y = tall ? h * 0.4 : h * 0.43;
    const come = still ? 1 : easeOut((t - 0.15) / 2.6), form = still ? 1 : easeBoth((t - 0.35) / 2.1);

    if (scene.ready) {
      // Round the back of the planet, slowly, so the bright edge is never in one place.
      const a = Math.PI * 0.5 + (still ? 0.7 : Math.sin(t * 0.21) * 0.9) - l.ex * 0.35, low = mix(mix(-0.97, -0.62, l.dawn), 0.42, up), side = Math.sqrt(1 - low * low);
      scene.planet({
        x, y: mix(y, h * 0.5, fall), r: R * (1 + fall * 4.6), gain: come,
        eye: { lat: 14 - l.ey * 5, lon: lon - (1 - come) * 70 - fall * 30 + (still ? 0 : Math.sin(t * 0.06) * 14), roll: fall * 40 },
        at: new Date(), sun: [Math.cos(a) * side, Math.sin(a) * side, low], sunny: 0.85 + up * 0.7,
      }, dpr, dt || 1);
    }
    const shake = Math.sin(t * 46) * l.no * 9;
    scene.mark({ x: x + shake, y: mix(y, h * 0.5, fall), r: R * 1.075 * (1 + fall * 9), t, form, tilt: [l.ex, -l.ey], heat: l.heat + l.dawn * 0.5, bad: clamp(l.no * 1.4), gain: 1 - easeIn((gone - 0.35) / 0.5) }, dpr);
  }, { fps: 60, redraw: `${typed}${bad}${open}` });

  const [a, b] = [APP_NAME.slice(0, 2), APP_NAME.slice(2)];
  return (
    <>
      <h1 className="gt-name" aria-label={APP_NAME}><span aria-hidden>{a}</span><i aria-hidden /><span aria-hidden>{b}</span></h1>
      <canvas ref={cv} className="gt" aria-hidden />
      {ok === false && (
        <div className="gt-still" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
          <img src={plateSrc("night")} alt="" /><svg viewBox="0 0 100 100"><path d={MARK_PATH} fillRule="evenodd" fill="currentColor" /></svg>
        </div>
      )}
    </>
  );
}
