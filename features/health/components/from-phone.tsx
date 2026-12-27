"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Box } from "@/components/page";

/**
 * How to get data out of the iPhone and into SAGE.
 *
 * No server can read Apple Health, so the phone has to send it. The address is
 * the webhook and not /api/health: that one wants a signed-in browser, and a
 * Shortcut is not one. Every key below is one the webhook already reads
 * (app/api/webhook/health/route.ts lists the aliases).
 */
const BODY = `{
  "steps": 8420,
  "sleepHours": 7.2,
  "restingHr": 58,
  "spo2": 97,
  "activeKcal": 420,
  "dietaryKcal": 2150,
  "proteinG": 118,
  "waterMl": 500,
  "weightKg": 71.4
}`;

const STEPS = [
  "In Shortcuts, open Automation and add Time of Day, 8:45 pm, daily, Run Immediately. SAGE closes the day at nine.",
  "Add Find Health Samples once for each figure you want: steps, sleep, resting heart rate, active energy, water, weight. Set each to Today.",
  "Add a Dictionary with the names on the right, each set to its sample.",
  "Add Get Contents of URL with the address on the right, method POST, JSON, and the Dictionary as the body.",
];

function CopyBtn({ text, what }: { text: string; what: string }) {
  const [said, setSaid] = useState<"" | "done" | "blocked">("");
  const copy = async () => {
    // Blocked outside a secure page and in some in-app browsers.
    setSaid(await navigator.clipboard.writeText(text).then(() => "done" as const, () => "blocked" as const));
    setTimeout(() => setSaid(""), 1800);
  };
  return <button className="act" onClick={() => void copy()} aria-label={`Copy ${what}`}>{said === "done" ? <Check aria-hidden /> : <Copy aria-hidden />}{said === "done" ? "Copied" : said === "blocked" ? "Select it instead" : "Copy"}</button>;
}

export function FromPhone() {
  // The key is named and never shown: this page is one screenshot from a chat.
  const url = `${typeof window === "undefined" ? "" : window.location.origin}/api/webhook/health?key=CRON_SECRET`;
  return (
    <Box title="Send it from your iPhone" n="five minutes, once" className="hlt-phone">
      <ol>{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="hlt-give">
        <code>{url}</code><CopyBtn text={url} what="the address" />
        <pre>{BODY}</pre><CopyBtn text={BODY} what="the names" />
      </div>
      <p>
        Swap CRON_SECRET for the value in Vercel, and treat the finished shortcut like a password. Send only what you have.
        Several small posts in a day are fine. MyFitnessPal has no public API, but it can write to Apple Health, and
        dietaryKcal carries that.
      </p>
    </Box>
  );
}
