"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Candles } from "@/components/candles";
import { Box } from "@/components/page";
import { HIDDEN, sayEye, wasRight, type Blind, type Eye } from "@/core/school/blind";
import { sound } from "@/lib/sound";
import { ask } from "@/lib/ask";
import { Knob } from "./parts";

/**
 * A chart with the name and the ending taken off.
 *
 * Everyone can see the pattern afterwards. This asks before, writes down how
 * sure you were, and over thirty of them says what your eye is worth.
 */
export function BlindChart({ eye, saved }: { eye: Eye | null; saved: (e: Eye | null) => void }) {
  const [b, setB] = useState<Blind | null>(null), [err, setErr] = useState(""), [sure, setSure] = useState(60), [said, setSaid] = useState<boolean | null>(null), [out, setOut] = useState(0);
  const deal = useCallback(() => {
    setB(null); setErr(""); setSaid(null); setOut(0); setSure(60);
    ask<Blind>("/api/school?view=blind").then(setB, (e: Error) => setErr(e.message));
  }, []);
  useEffect(deal, [deal]);
  // The ending is let out a day at a time.
  useEffect(() => {
    if (said === null || out >= HIDDEN) return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(() => { setOut(quick ? HIDDEN : out + 1); if (!quick) sound.detent(); }, quick ? 0 : 90);
    return () => clearTimeout(id);
  }, [said, out]);

  const call = (up: boolean) => {
    if (!b || said !== null) return;
    setSaid(up); sound.blip();
    ask<Eye | null>("/api/school", { action: "guess", symbol: b.symbol, from: b.from, up, sure: sure / 100, move: b.move }).then(saved, () => setErr("That guess wasn't saved."));
  };
  const over = said !== null && out >= HIDDEN, good = b && said !== null && wasRight({ symbol: "", from: "", up: said, sure: 0, move: b.move, at: "" });

  return (
    <div className="pg-split">
      <Box title={over && b ? `${b.symbol}, from ${new Date(`${b.from}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" })}` : "Somebody's real chart, name removed"} n={over && b ? `${b.move >= 0 ? "+" : "−"}${Math.abs(b.move).toFixed(1)}% in the ${HIDDEN} days` : `${HIDDEN} days hidden`}>
        {err && <p className="ms-err" role="alert">{err}</p>}
        {!b ? !err && <p className="waiting"><i className="spin-b" /> Drawing one</p> : (
          <>
            <Candles candles={[...b.shown, ...b.hidden.slice(0, out)]} ahead={HIDDEN - out} volume blank height={340} mark={said === null ? undefined : { at: b.shown[b.shown.length - 1].c, text: "you decided here" }} label="An unnamed share price over ninety days, starting at 100" />
            {!over ? (
              <div className="ms-call">
                <Knob label="How sure are you?" value={sure} set={setSure} min={50} max={99} say={(n) => (n === 50 ? "50%, a coin toss" : `${n}%`)} />
                <button className="act up" onClick={() => call(true)} disabled={said !== null}><ArrowUp aria-hidden /> Higher in {HIDDEN} days</button>
                <button className="act dn" onClick={() => call(false)} disabled={said !== null}><ArrowDown aria-hidden /> Lower</button>
              </div>
            ) : (
              <div className="ms-end" role="status">
                <p><b className={good ? "up" : "dn"}>{good ? "Right." : "Wrong."}</b> You were {sure}% sure it would end {said ? "higher" : "lower"}. It {b.move >= 0 ? "rose" : "fell"} {Math.abs(b.move).toFixed(1)}%.</p>
                <button className="act go" onClick={deal} autoFocus>Another</button>
              </div>
            )}
          </>
        )}
        {err && !b && <button className="act" onClick={deal}>Try again</button>}
      </Box>
      <Box title="Your eye" n={eye ? `${eye.n} chart${eye.n === 1 ? "" : "s"}` : undefined}>
        {!eye ? <p className="ms-note">Say up or down, and how sure you are. After ten this starts telling you whether being sure means anything.</p> : (
          <>
            <p className="ms-note">{sayEye(eye)}</p>
            <div className="ms-cal" role="img" aria-label={eye.bands.filter((x) => x.n).map((x) => `${Math.round(x.from * 100)}% sure: right ${x.right} of ${x.n}`).join("; ")}>
              {eye.bands.map((x) => (
                <div key={x.from}>
                  <span className="n">{x.n ? `${x.right} of ${x.n}` : ""}</span>
                  <i>{x.n > 0 && <b style={{ height: `${(x.right / x.n) * 100}%` }} />}<u style={{ bottom: `${(x.from + 0.05) * 100}%` }} /></i>
                  <span>{Math.round(x.from * 100)}%{x.from === 0.9 ? "+" : ""}</span>
                </div>
              ))}
            </div>
            <p className="ms-note">Bars are how often you were right. The marks are how sure you said you were. A good eye puts one on the other.</p>
            <p className="ms-note">Score {eye.score.toFixed(3)}. A coin gets 0.250, and lower is better.</p>
          </>
        )}
      </Box>
    </div>
  );
}
