"use client";

import { useEffect, useState } from "react";
import { MUSCLE_NAMES, type Muscle, type Worked } from "@/core/health/lift";
import "./gym.css";

type Paths = Record<string, string>;
const STILL = new Set(["head", "hair", "hands", "feet", "ankles", "knees", "neck"]);

/**
 * What you worked, on you.
 *
 * Brighter is more sets, against the most-worked muscle in the same stretch.
 * The words beside it say the same thing with numbers.
 */
export function Body({ worked, say }: { worked: Worked; say: string }) {
  const [art, setArt] = useState<{ FRONT: Paths; BACK: Paths } | null>(null);
  useEffect(() => { let live = true; void import("./figure-data").then((m) => live && setArt(m)); return () => { live = false; }; }, []);
  const most = Math.max(1, ...Object.values(worked));
  const side = (p: Paths) => Object.entries(p).map(([slug, d]) => {
    const n = worked[slug as Muscle] ?? 0;
    return <path key={slug} d={d} className={n ? "lit" : STILL.has(slug) ? "still" : ""} style={n ? { fillOpacity: 0.3 + 0.7 * (n / most) } : undefined}>{n > 0 && <title>{`${MUSCLE_NAMES[slug as Muscle]}, ${n} set${n === 1 ? "" : "s"}`}</title>}</path>;
  });
  return (
    <div className="body-fig" role="img" aria-label={say || "Nothing worked yet"}>
      {art && <><svg viewBox="96 60 532 1330">{side(art.FRONT)}</svg><svg viewBox="820 60 532 1330">{side(art.BACK)}</svg></>}
    </div>
  );
}
