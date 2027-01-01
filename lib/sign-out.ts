"use client";

import { lineNow, offlineStore } from "@/lib/offline";
import { forgetAll } from "@/lib/share";

/** Out, with nothing left on the device. What hasn't been sent is sent first, or asked about. */
export async function signOut(): Promise<void> {
  if (lineNow().waiting || lineNow().stuck) {
    await offlineStore().then((s) => s.send()).catch(() => undefined);
    const n = lineNow().waiting + lineNow().stuck;
    if (n && !confirm(`${n} change${n === 1 ? " has" : "s have"} not been saved to your account yet. Log out and lose ${n === 1 ? "it" : "them"}?`)) return;
  }
  await Promise.allSettled([fetch("/api/auth/logout", { method: "POST" }), forgetAll(), offlineStore().then((s) => s.forget(true))]);
  // A full reload: the cookie is gone, and every page held behind it goes too.
  window.location.href = "/login";
}
