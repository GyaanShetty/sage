"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";
import { useFeed } from "@/lib/feed";
import { Pair } from "./pair";
import "./links.css";

interface Heard { at: string; day: string; read: string[] }
const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 2 ? "just now" : m < 90 ? `${m} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };

export function CopyBtn({ text, say, what }: { text: string | (() => Promise<string>); say: string; what?: string }) {
  const [said, setSaid] = useState<"" | "done" | "blocked">("");
  const copy = async () => {
    let ok = false;
    try {
      if (typeof text === "string") await navigator.clipboard.writeText(text);
      // Safari lets go of the tap while the text is fetched, unless the promise itself is handed over.
      else if (typeof ClipboardItem !== "undefined") await navigator.clipboard.write([new ClipboardItem({ "text/plain": text().then((t) => new Blob([t], { type: "text/plain" })) })]);
      else await navigator.clipboard.writeText(await text());
      ok = true;
    } catch { /* said below */ }
    setSaid(ok ? "done" : "blocked"); setTimeout(() => setSaid(""), 2500);
  };
  return <button type="button" className="act" onClick={() => void copy()} aria-label={what}>{said === "done" ? <Check aria-hidden /> : <Copy aria-hidden />}{said === "done" ? "Copied" : said === "blocked" ? "Couldn't copy" : say}</button>;
}
const script = async () => { const r = await fetch("/api/widget/script"); if (!r.ok) throw new Error("no script"); return r.text(); };

/** Getting steps out of the phone. No website can read them, so the phone sends them to an address of its own. */
export function PhoneLink({ heard }: { heard?: Heard | null }) {
  const feed = useFeed<{ path: string | null; heard: Heard | null }>("/api/health/phone", { everyMs: 60_000, scopes: ["phone"] }), [kind, setKind] = useState<"iphone" | "android">("android"), [sure, setSure] = useState(false), [said, setSaid] = useState("");
  const last = feed.data?.heard ?? heard ?? null, url = feed.data?.path ? `${typeof window === "undefined" ? "" : location.origin}${feed.data.path}` : "";
  const renew = async () => { const r = await fetch("/api/health/phone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ renew: "phone" }) }).then((x) => x.json()).catch(() => null); setSure(false); setSaid(r?.ok ? "The old address no longer works. Copy the new one into your phone." : "That did not work. Try it again."); if (r?.ok) { const { notifyDataChanged } = await import("@/lib/live"); notifyDataChanged("phone"); } };
  return (
    <section className="k-card lk">
      <header className="k-h"><h2>{kind === "android" ? "Google Fit" : "Steps from my phone"}</h2><div className="pick" role="group" aria-label="Phone">{([["android", "Android"], ["iphone", "iPhone"]] as const).map(([k, say]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{say}</button>)}</div></header>
      <p className="lk-heard">{last ? <>Last heard <b>{ago(last.at)}</b>: {last.read.join(", ")}.</> : "Nothing heard yet. Set this up once and it runs by itself."}</p>
      {feed.data && !url ? <p className="k-err">SAGE has no secret to make an address from. Set SAGE_PASSWORD or KEY_SECRET in Vercel.</p> : kind === "iphone" && <div className="lk-url"><CopyBtn text={url} say="Copy my address" /><span>It is private. Anyone who has it can write to your health figures, though not read them.</span></div>}
      {kind === "iphone" ? <ol>
        <li>In Shortcuts make a new shortcut and add <b>Find Health Samples</b>. Set Type to Steps, Start Date to Today, and Group By to Day.</li>
        <li>Add another <b>Find Health Samples</b> the same way for Active Energy. That is the Move ring in Fitness.</li>
        <li>Add <b>Get Contents of URL</b>. Paste the address, set Method to POST and Request Body to JSON. Add two Text fields: <code>steps</code> with the first samples, <code>activeKcal</code> with the second.</li>
        <li>Press play once and allow it. The line above changes to “just now”.</li>
        <li>Under Automation choose <b>App</b>, pick one you open often, Is Opened, Run Immediately, and have it run the shortcut.</li>
      </ol> : <>
        <ol>
          <li>In Google Fit open Profile, then Settings, and turn on <b>Sync Fit with Health Connect</b>.</li>
          <li>Install <a href="https://owen282000.com/life-dashboard/android/" target="_blank" rel="noreferrer">Life Dashboard</a>. It is open source, free from its GitHub page and paid on Google Play.</li>
          <li>Scan this code with the scanner inside that app and tap <b>Pair</b>. If SAGE is open on the phone, one tap here does the same.<Pair url={url} /></li>
          <li>Allow steps, total calories, distance and sleep, then tap <b>Sync Now</b>. The line above changes to “just now”.</li>
        </ol>
        <details className="lk-more"><summary>Bring in past days, or set it up by hand</summary><p>For the days before today tap <b>Send history</b> in the app and choose 30 days. By hand: on its Health tab tap <b>Add destination</b>, paste the address under Webhook URL and tap <b>Add webhook</b>.</p><CopyBtn text={url} say="Copy my address" /></details>
      </>}
      <p className="k-note">{kind === "iphone" ? "An iPhone keeps Health shut while it is locked, which is why this runs when you open an app and not at a set time. More fields work too: distanceKm, sleepHours, restingHr, weightKg." : "It then sends by itself on a schedule. Google closed Fit to new websites in 2024, so the phone has to pass the figures on. Any other app that shares with Health Connect comes through the same way. The code holds a private address, so don't share a picture of it."} {sure ? <><button type="button" className="ft-link" onClick={() => void renew()}>Yes, stop the old address</button> or <button type="button" className="ft-link" onClick={() => setSure(false)}>keep it</button></> : <button type="button" className="ft-link" onClick={() => setSure(true)}>Make a new address</button>}</p>
      {said && <p className="k-note" role="status">{said}</p>}
    </section>
  );
}

function Widgets({ float }: { float: ReactNode }) {
  const [sure, setSure] = useState(false), [said, setSaid] = useState("");
  const renew = async () => { const r = await fetch("/api/health/phone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ renew: "glance" }) }).then((x) => x.json()).catch(() => null); setSure(false); setSaid(r?.ok ? "Done. Copy the script and download the extension again." : "That did not work. Try it again."); };
  return (
    <div className="lk-two">
      <section className="lk"><header className="k-h"><h2>Widget on my iPhone</h2></header>
        <p>Steps, calories, water, today&apos;s workout and tasks, on the Home Screen or Lock Screen. The wider ones have buttons to add a drink.</p>
        <CopyBtn text={script} say="Copy the widget" />
        <ol><li>Open this page on your iPhone and get <a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noreferrer">Scriptable</a>, which is free.</li><li>Copy the widget, tap + in Scriptable, paste, and name it SAGE.</li><li>Hold the Home Screen, add a Scriptable widget, then hold it, Edit Widget, and choose SAGE.</li></ol></section>
      <section className="lk"><header className="k-h"><h2>On my laptop</h2></header>
        <p>The extension puts the same in Chrome or Edge, one click or Alt+Shift+S away. It can stay open at the side. Right-click a page to save it, or some words to ask about them.</p>
        <a className="act" href="/api/widget/extension" download><Download aria-hidden /> Download the extension</a>
        <ol><li>Unzip it and keep the folder somewhere it can stay.</li><li>Open <code>chrome://extensions</code> or <code>edge://extensions</code> and switch on Developer mode.</li><li>Choose Load unpacked and pick the folder, then pin SAGE from the puzzle menu.</li></ol>
        {float}
        <p className="k-note">The floating window stays on top of everything while this tab is open. On a Mac, the iPhone widget can also sit on your desktop: right-click the desktop, Edit Widgets, and look under Scriptable.</p></section>
      <p className="k-note lk-foot">The widget and the extension carry a key that can see these figures and your next few tasks, add a drink and add a task. Nothing else. Lost a device? {sure ? <><button type="button" className="ft-link" onClick={() => void renew()}>Yes, stop the old key</button> or <button type="button" className="ft-link" onClick={() => setSure(false)}>keep it</button></> : <button type="button" className="ft-link" onClick={() => setSure(true)}>Replace the key</button>}{said && <span role="status"> {said}</span>}</p>
    </div>
  );
}
export function Links({ heard, float }: { heard: Heard | null; float: ReactNode }) { return <><PhoneLink heard={heard} /><Widgets float={float} /></>; }
