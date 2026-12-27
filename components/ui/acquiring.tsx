"use client";

import { useEffect, useState } from "react";
import "../page.css";

/**
 * Waiting on something, and what.
 *
 * No bar: nothing here knows how far along a fetch is. It names the source and,
 * once it is slow enough to be worth remarking on, says for how long.
 */
export function Acquiring({ label, className = "" }: { label: string; className?: string }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <p className={`waiting ${className}`} role="status"><i className="spin-b" /> Reading {label}{s > 2 ? `, ${s}s` : ""}</p>;
}
