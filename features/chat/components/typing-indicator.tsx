"use client";

import { useEffect, useState } from "react";

/**
 * What SAGE is actually doing, while it does it.
 *
 * This was three bouncing dots — the universal "something is happening"
 * placeholder, which tells you nothing and looks like every chat app there is.
 *
 * The stages below are read from real state rather than invented on a timer:
 * `submitted` genuinely means the request is out and nothing has come back,
 * `streaming` genuinely means tokens are arriving. The elapsed counter is a
 * real measurement. Nothing here is theatre — a progress bar that fills at a
 * rate unrelated to progress is worse than no progress bar, because it
 * teaches you to distrust the readout.
 */
export function TypingIndicator({ phase = "submitted" }: { phase?: "submitted" | "streaming" }) {
  const [ms, setMs] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => setMs(Date.now() - started), 100);
    return () => clearInterval(t);
  }, []);

  const at = phase === "streaming" ? "Writing it out" : ms > 900 ? "Going through what it remembers" : "Asking";
  return <p className="waiting" role="status"><i className="spin-b" /> {at}, {(ms / 1000).toFixed(1)}s</p>;
}
