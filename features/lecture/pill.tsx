"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import "./pill.css";

/** The microphone is never on without the page saying so, wherever it is. */
export function LecturePill() {
  const [on, setOn] = useState(false), at = usePathname();
  useEffect(() => { const f = (e: Event) => setOn(!!(e as CustomEvent).detail); window.addEventListener("sage:lecture", f); return () => window.removeEventListener("sage:lecture", f); }, []);
  return on && at !== "/lecture" ? <Link className="lc-pill" href="/lecture"><i aria-hidden />Recording a lecture</Link> : null;
}
