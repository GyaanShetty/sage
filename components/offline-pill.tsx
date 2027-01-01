"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CloudOff, CloudUpload } from "lucide-react";
import type { Op } from "@/core/offline";
import { lineFirst, lineNow, offlineStore, onLine } from "@/lib/offline";
import { TZ } from "@/lib/config";
import "./offline-pill.css";

/**
 * Says when there is no connection and what is waiting for one. With a line
 * and nothing waiting there is nothing here at all.
 */
export function OfflinePill() {
  const line = useSyncExternalStore(onLine, lineNow, lineFirst), [open, setOpen] = useState(false), [list, setList] = useState<Op[]>([]);
  // Reading ahead waits until the page is up and has been looked at for a bit.
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") void offlineStore().then((s) => s.ahead()).catch(() => undefined); };
    const first = setTimeout(go, 7_000), every = setInterval(go, 5 * 60_000), back = () => { if (lineNow().waiting) go(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(first); clearInterval(every); document.removeEventListener("visibilitychange", back); };
  }, []);
  useEffect(() => { if (open) void offlineStore().then((s) => s.waiting()).then(setList).catch(() => undefined); }, [open, line]);
  const n = line.waiting, calm = line.online && !line.stuck && !line.signin;
  // A change on its way out for a second isn't news.
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (!calm || !n) { setSlow(false); return; } const t = setTimeout(() => setSlow(true), 4_000); return () => clearTimeout(t); }, [calm, n]);
  useEffect(() => { if (calm && !n) setOpen(false); }, [calm, n]);
  if (calm && !slow) return null;
  const many = `${n} change${n === 1 ? "" : "s"}`;
  const said = line.signin ? "Sign in again to save your changes" : line.stuck ? `${line.stuck} change${line.stuck === 1 ? "" : "s"} could not be saved` : !line.online ? (n ? `Offline, ${many} kept here` : "Offline") : `Saving ${many}`;
  const act = (f: "throwAway" | "tryAgain", o: Op) => void offlineStore().then((s) => s[f](o.n!)).catch(() => undefined);
  return (
    <div className="of">
      {open && <section aria-label="Waiting to be saved">
        <p>{line.signin ? "Your session ran out. Nothing is lost. It is saved as soon as you are signed in." : n || line.stuck ? "These are on this device and go to your account when there is a connection." : "Tasks, notes, study cards and gym sets still work, and are saved when the connection is back. Chat, news and markets need one."}</p>
        {list.length > 0 && <ul>{list.map((o) => <li key={o.n}><span>{o.what}</span><time dateTime={o.at}>{new Date(o.at).toLocaleString("en-GB", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit" })}</time>{o.bad && <><em>{o.bad}</em><div><button className="act" onClick={() => act("tryAgain", o)}>Try again</button><button className="act" onClick={() => act("throwAway", o)}>Throw it away</button></div></>}</li>)}</ul>}
        {line.signin && <a className="act go" href="/login">Sign in</a>}
      </section>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{line.online ? <CloudUpload aria-hidden /> : <CloudOff aria-hidden />}<span role="status">{said}</span></button>
    </div>
  );
}
