"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usePulse } from "@/features/pulse/use-pulse";
import { OWNER, TZ } from "@/lib/config";
import { sound } from "@/lib/sound";
import { Engraving } from "./engraving";
import { Reactor } from "./reactor";
import { Scramble } from "./scramble";
import "./boot.css";

/** Together at 1.5, said at 1.7, gone by 2.9. */
const BUILT_S = 1.5, SAID_MS = 1250, GONE_MS = 2900;

/**
 * Coming on. Once per session, and any key or click ends it.
 *
 * The reactor goes together, then it says hello and how things stand. That
 * last line is the real reading from Pulse, the one the bar would have asked
 * for anyway. If it has not come back in time the line is simply not there.
 */
export function BootSequence() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("sage-booted")) return;
      sessionStorage.setItem("sage-booted", "1");
    } catch {}
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setShow(true);
    // On a cold load the page has not been touched, so this arms itself and
    // plays on the first gesture instead of into a suspended context.
    sound.intro(6);
  }, []);

  return <AnimatePresence>{show && <Boot done={() => setShow(false)} />}</AnimatePresence>;
}

function Boot({ done }: { done: () => void }) {
  const { pulse } = usePulse(0);
  const [said, setSaid] = useState(false);
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: TZ }).format(now));
  const hello = hour < 5 ? `Up late, ${OWNER}` : `Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${OWNER}`;

  useEffect(() => {
    const a = setTimeout(() => setSaid(true), SAID_MS), b = setTimeout(done, GONE_MS);
    window.addEventListener("keydown", done);
    return () => { clearTimeout(a); clearTimeout(b); window.removeEventListener("keydown", done); };
  }, [done]);

  return (
    <motion.div className="boot" onClick={done} role="status" aria-label="Starting" exit={{ opacity: 0 }} transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}>
      <motion.div className="boot-far" exit={{ scale: 1.5 }} transition={{ duration: 0.6, ease: [0.4, 0, 1, 1] }}><Engraving wave={said} radius={0.32} narrow={0.47} /></motion.div>
      <motion.div className="boot-core" exit={{ scale: 3.4 }} transition={{ duration: 0.55, ease: [0.5, 0, 0.9, 0.4] }}>
        <Reactor build={BUILT_S} level={said ? 0.8 : 0.25} kick={said} />
      </motion.div>
      <div className="boot-say">
        <b><Scramble text={said ? hello : ""} ms={420} /></b>
        {said && (
          <>
            <span>{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(now)}</span>
            {pulse && <span className={pulse.lines.some((l) => l.state === "down") ? "bad" : undefined}>{pulse.headline}</span>}
          </>
        )}
      </div>
    </motion.div>
  );
}
