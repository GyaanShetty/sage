"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint } from "lucide-react";
import { Engraving } from "@/components/engraving";
import { Reactor } from "@/components/reactor";
import { APP_NAME } from "@/lib/config";
import "@/components/page.css";
import "./login.css";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** Goes up once for each thing worth a wave: a key, a refusal, getting in. */
  const [wave, setWave] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const getIn = () => {
    setOpen(true); setWave((n) => n + 1);
    // Long enough to see it open. The page behind it is loading meanwhile.
    router.prefetch("/dashboard");
    setTimeout(() => { router.push("/dashboard"); router.refresh(); }, 420);
  };
  const refuse = (why: string) => { setError(why); setWave((n) => n + 1); };

  const submit = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        getIn();
        return;
      }
      // Surface the server's reason — the throttle says how long to wait, and
      // "wrong password" when you are actually rate-limited is a lie.
      const j = await res.json().catch(() => null);
      refuse(j?.error ?? "Wrong password.");
    } catch {
      refuse("Couldn't reach the server.");
    }
    setBusy(false);
    inputRef.current?.select();
  };

  /**
   * Sign in with the device instead of the password.
   *
   * Only offered once a passkey exists — the options endpoint 404s otherwise,
   * and a Face ID button that always fails is worse than no button. The
   * browser does the hard part: it will only sign for the origin the
   * credential was registered to, so a lookalike page cannot ask for this.
   */
  const [hasPasskey, setHasPasskey] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.PublicKeyCredential) return;
    fetch("/api/auth/passkey/login")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setHasPasskey(!!j?.ok))
      .catch(() => undefined);
  }, []);

  const signInWithDevice = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkey/login");
      const opt = await optRes.json();
      if (!opt?.ok) { refuse(opt?.error ?? "No passkey available."); setBusy(false); return; }

      const assertion = await startAuthentication({ optionsJSON: opt.data });

      const res = await fetch("/api/auth/passkey/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ response: assertion }),
      });
      const j = await res.json().catch(() => null);
      if (res.ok && j?.ok) {
        getIn();
        return;
      }
      refuse(j?.error ?? "That did not verify.");
    } catch (e) {
      // A cancelled prompt is not a failure worth shouting about.
      const msg = (e as Error).name === "NotAllowedError" ? null : (e as Error).message;
      if (msg) refuse(msg.slice(0, 140));
    }
    setBusy(false);
  };

  return (
    <main className={`lgn${open ? " open" : ""}`}>
      <div className="lgn-far"><Engraving wave={wave} bad={!!error} radius={0.27} /></div>
      <div className="lgn-core">
        <Reactor level={open ? 1 : busy ? 0.8 : password ? 0.55 : 0.25} kick={wave} build={1.4} />
        <h1>{APP_NAME}</h1>
      </div>
      {/* Its entrance is CSS and ends visible whatever happens. A panel that
          failed to animate once made the only way in invisible. */}
      <form className="lgn-in" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label htmlFor="pw">Password</label>
        <div key={error ?? "ok"} className={error ? "bad" : undefined}>
          <input
            id="pw" ref={inputRef} className="fld" type="password" value={password} autoFocus autoComplete="current-password"
            onChange={(e) => { setPassword(e.target.value); setError(null); setWave((n) => n + 1); }}
            aria-invalid={!!error} aria-describedby={error ? "pw-err" : undefined}
          />
          <button className="act go" disabled={busy || !password}>{busy ? <i className="spin-b" /> : "Open"}</button>
        </div>
        {error && <p id="pw-err" role="alert">{error}</p>}
        {hasPasskey && <button type="button" onClick={signInWithDevice} disabled={busy} className="act"><Fingerprint aria-hidden /> Use this device instead</button>}
      </form>
    </main>
  );
}
