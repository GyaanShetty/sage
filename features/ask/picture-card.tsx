"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { setAs } from "@/core/picture";
import { become, loadAsked, madeOf, useAsked } from "@/features/glyphs/become";
import { useGlyphs } from "@/features/glyphs/use-glyphs";

const whole = () => ({ x: 0, y: 0, w: 1, h: 1 }), FRESH = 90_000;

/**
 * A picture of what was asked about, in characters, inside the answer.
 *
 * It is made in the browser and kept there. An old conversation shows the one
 * it had, or offers to make it again, and never sets off drawing by itself.
 */
export function PictureCard({ of, at }: { of: string; at: number }) {
  const box = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false), tried = useRef(false);
  const list = useAsked((s) => s.list), busy = useAsked((s) => (s.busy?.ask === of ? s.busy : null)), [err, setErr] = useState("");
  const { ok, show } = useGlyphs(box, { area: whole, cell: 4, onReady: () => setReady(true) });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the list is what it is looked up in
  const it = madeOf(of), has = list.length > 0 && it ? it : null;

  const make = useCallback(async () => { setErr(""); if (!(await become(of))) setErr(useAsked.getState().error); }, [of]);
  useEffect(() => { loadAsked(); if (tried.current || madeOf(of) || Date.now() - at > FRESH) return; tried.current = true; void make(); }, [of, at, make]);
  const word = busy?.name ?? of;
  useEffect(() => { if (ready) void show(has ? { id: "photo", photo: has.photo } : { id: "word", text: setAs(word) }, has ? 1.8 : 1.1); }, [ready, has, word, show]);

  if (ok === false) return null;
  return (
    <figure className="ak-pic">
      <div ref={box} role="img" aria-label={has ? `${has.name}, drawn in characters` : word} />
      <figcaption role="status">
        {busy ? busy.doing : has ? (has.href ? <a href={has.href} target="_blank" rel="noreferrer">{has.credit}</a> : has.credit) : <>{err && <span>{err}</span>}<button className="act" onClick={() => void make()}>{err ? "Try again" : "Draw it"}</button></>}
        {has && !busy && <button className="act" onClick={() => window.dispatchEvent(new CustomEvent("sage:picture", { detail: of }))}>Put it on Home</button>}
      </figcaption>
    </figure>
  );
}
