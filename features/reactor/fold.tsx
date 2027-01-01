"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { PLATES, plateSrc, type Plate } from "@/components/plates";
import { PAGES, type Item } from "@/features/shell/components/pages";
import type { Reading } from "./use-telemetry";

/**
 * Every page, on a folding screen: one photograph to a panel, its pages
 * listed on it.
 *
 * All the names are there at once and stay where they are, so a page is found
 * by where it sits. The panel in hand opens wider and says what each of its
 * pages would.
 */
/** Where to look in a tall, narrow cut of each. */
const TALL_AT: Partial<Record<Plate, string>> = { curb: "34% 40%", office: "22% 60%", runner: "74% 50%", rig: "40% 30%", sun: "52% 40%", newsroom: "30% 42%" };
interface Panel { name: string; plate: Plate; pages: { p: Item; i: number }[] }
const PANELS: [string, string[], Plate][] = [["Now", ["NOW"], "coast"], ["Work", ["WORK"], "office"], ["Money", ["MONEY"], "curb"], ["Mind", ["MIND"], "rig"], ["Self", ["SELF"], "sun"], ["World", ["WORLD", "SYSTEM"], "night"]];
export const FOLD: Panel[] = PANELS.map(([name, groups, plate]) => ({ name, plate, pages: PAGES.map((p, i) => ({ p, i })).filter((x) => groups.includes(x.p.group)) }));
/** Pages with a picture of their own. */
const OWN: Record<string, Plate> = { "/morning": "dawn", "/news": "newsroom", "/crowler": "mumbai", "/health": "runner", "/fitness": "runner", "/console": "gauges" };
const TALL = Math.max(...FOLD.map((f) => f.pages.length));
const panelOf = (i: number) => FOLD.findIndex((f) => f.pages.some((x) => x.i === i));

/** The page one key away. Null past the right edge, where the list begins. */
export function step(i: number, key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"): number | null {
  const c = panelOf(i), list = FOLD[c].pages, r = list.findIndex((x) => x.i === i);
  if (key === "ArrowUp" || key === "ArrowDown") return list[Math.min(list.length - 1, Math.max(0, r + (key === "ArrowDown" ? 1 : -1)))].i;
  const to = FOLD[c + (key === "ArrowRight" ? 1 : -1)];
  return to ? to.pages[Math.min(r, to.pages.length - 1)].i : key === "ArrowRight" ? null : i;
}

interface Props {
  chosen: number;
  /** Which pages match what has been typed. Null when nothing has. */
  matches: Set<string> | null;
  readings: Record<string, Reading>;
  here: string;
  onPick: (i: number) => void;
  onOpen: (i: number) => void;
}

export const Fold = memo(function Fold({ chosen, matches, readings, here, onPick, onOpen }: Props) {
  const box = useRef<HTMLElement>(null), [narrow, setNarrow] = useState(false), open = panelOf(chosen);
  useEffect(() => { const q = matchMedia("(max-width: 1100px)"), read = () => setNarrow(q.matches); read(); q.addEventListener("change", read); return () => q.removeEventListener("change", read); }, []);
  // One stop for Tab. Once in here, the arrows carry the focus with them.
  useEffect(() => { if (box.current?.contains(document.activeElement)) box.current.querySelector<HTMLElement>(`[data-i="${chosen}"]`)?.focus(); }, [chosen]);
  return (
    <nav ref={box} className="fold" aria-label="Every page" style={{ "--rows": TALL } as CSSProperties}>
      {FOLD.map((f, c) => {
        const plate = (c === open && OWN[PAGES[chosen].href]) || f.plate;
        return (
          <section key={f.name} className={`fold-p${c === open ? " open" : ""}`} style={{ "--c": c } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
            <img key={plate} src={plateSrc(plate)} alt="" style={{ objectPosition: (!narrow && TALL_AT[plate]) || PLATES[plate].at }} />
            <h2><button type="button" tabIndex={narrow ? 0 : -1} aria-expanded={narrow ? c === open : undefined} onClick={() => onPick(f.pages[0].i)}>{f.name}</button></h2>
            <ul>{f.pages.map(({ p, i }) => (
              <li key={p.href}>
                <button type="button" data-i={i} tabIndex={narrow || i === chosen ? 0 : -1} aria-current={here === p.href ? "page" : undefined}
                  className={`${i === chosen ? "on" : ""}${matches && !matches.has(p.href) ? " out" : ""}`}
                  onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== chosen) onPick(i); }} onFocus={() => { if (i !== chosen) onPick(i); }} onClick={() => onOpen(i)}>
                  <span>{p.label}{readings[p.href]?.late && <i><span className="sr-only">, late</span></i>}</span>
                  <em>{readings[p.href]?.value ?? p.hint}</em>
                </button>
              </li>))}</ul>
          </section>
        );
      })}
    </nav>
  );
});
