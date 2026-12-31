"use client";

import { useEffect, useMemo, useState } from "react";
import { QrCode, Smartphone } from "lucide-react";
import { pairLink, pairSecret } from "@/core/health/pair";

/** Dark on light with a clear edge of four squares, which is what cameras are built for. */
function Code({ text }: { text: string }) {
  const [d, setD] = useState<{ n: number; path: string } | null>(null);
  useEffect(() => {
    let live = true;
    void import("qrcode-generator").then(({ default: make }) => {
      const q = make(0, "M"); q.addData(text); q.make();
      let path = ""; const n = q.getModuleCount();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
      if (live) setD({ n: n + 8, path });
    });
    return () => { live = false; };
  }, [text]);
  return d ? <svg className="lk-qr" viewBox={`0 0 ${d.n} ${d.n}`} shapeRendering="crispEdges" role="img" aria-label="Code to scan with Life Dashboard on your phone"><rect width={d.n} height={d.n} fill="#ffffff" /><path d={d.path} fill="#0a0a0a" /></svg> : null;
}

/** A tap on the phone itself, a code to scan from anywhere else. Drawn only when asked for: it holds the private address. */
export function Pair({ url }: { url: string }) {
  const link = useMemo(() => (url ? pairLink(url, pairSecret()) : ""), [url]), [open, setOpen] = useState(false), [here, setHere] = useState(false);
  useEffect(() => { setHere(/Android/i.test(navigator.userAgent)); }, []);
  if (!link) return null;
  return (
    <div className="lk-pair">
      {here && <a className="act go" href={link}><Smartphone aria-hidden /> Connect this phone</a>}
      <button type="button" className={`act ${here ? "" : "go"}`} aria-expanded={open} onClick={() => setOpen(!open)}><QrCode aria-hidden /> {open ? "Hide the code" : here ? "Show a code for another phone" : "Show the code"}</button>
      {open && <Code text={link} />}
    </div>
  );
}
