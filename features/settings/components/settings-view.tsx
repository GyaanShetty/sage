"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, LogOut, Music } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { APP_NAME } from "@/lib/config";
import { forgetAll } from "@/lib/share";
import { Preferences } from "./preferences";
import { Diagnostics } from "./diagnostics";
import { Vitals } from "./vitals";
import { Passkeys } from "./passkeys";
import { CalendarFeeds } from "./calendar-feeds";
import { OutlookCard } from "./outlook-card";
import { Row } from "./row";
import "../settings.css";

function Connection({ provider, connected, configured, expired, needs, onDone }: {
  provider: string; connected: boolean; configured: boolean; expired: boolean; needs: string; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const disconnect = async () => {
    setBusy(true);
    await fetch("/api/integrations/disconnect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider }),
    }).catch(() => null);
    setBusy(false);
    onDone();
  };
  if (connected) return <><span className="set-ok">Connected</span><button onClick={disconnect} disabled={busy} className="act">Disconnect</button></>;
  if (!configured) return <span className="set-off">Needs {needs}</span>;
  return <>{expired && <span className="set-bad">Signed out</span>}<a href={`/api/integrations/${provider}`} className="act go">{expired ? "Reconnect" : "Connect"}</a></>;
}

export function SettingsView({
  googleConnected,
  googleConfigured,
  spotifyConnected,
  spotifyConfigured,
  ticktickConnected = false,
  ticktickConfigured = false,
  expired = [],
}: {
  googleConnected: boolean;
  googleConfigured: boolean;
  spotifyConnected: boolean;
  spotifyConfigured: boolean;
  ticktickConnected?: boolean;
  ticktickConfigured?: boolean;
  /** Providers that were connected and have since been signed out. */
  expired?: string[];
}) {
  const router = useRouter();
  const refresh = () => router.refresh();
  const on = [googleConnected, spotifyConnected, ticktickConnected].filter(Boolean).length;
  const out = expired.length;

  const signOut = () => {
    // Hard navigation: the cookie is gone, and every cached page rendered
    // behind it has to go with it.
    void Promise.all([fetch("/api/auth/logout", { method: "POST" }), forgetAll()]).finally(() => { window.location.href = "/login"; });
  };

  return (
    <div className="pg set">
      <PageHead
        title={out ? `${out} connection${out === 1 ? " has" : "s have"} signed out` : on ? `${on} connected` : "Nothing connected yet"}
        facts={["Switches are kept on this device."]}
      >
        <button onClick={signOut} className="act"><LogOut aria-hidden /> Log out</button>
      </PageHead>

      <div className="pg-half">
        <div className="pg-stack">
          <Box title="Connections">
            <Row icon={CalendarDays} name="Google Calendar and Gmail" note={`Lets ${APP_NAME} read your schedule and unread mail.`}>
              <Connection provider="google" connected={googleConnected} configured={googleConfigured} expired={expired.includes("google")} needs="GOOGLE_OAUTH_CLIENT_ID" onDone={refresh} />
            </Row>
            <Row icon={CheckCircle2} name="TickTick" note="Its tasks and deadlines show up beside the rest.">
              <Connection provider="ticktick" connected={ticktickConnected} configured={ticktickConfigured} expired={expired.includes("ticktick")} needs="TICKTICK_CLIENT_ID" onDone={refresh} />
            </Row>
            <Row icon={Music} name="Spotify" note="What is playing, and playing by voice.">
              <Connection provider="spotify" connected={spotifyConnected} configured={spotifyConfigured} expired={expired.includes("spotify")} needs="SPOTIFY_CLIENT_ID" onDone={refresh} />
            </Row>
          </Box>
          <OutlookCard />
          <CalendarFeeds />
          <Vitals />
        </div>
        <div className="pg-stack">
          <Preferences />
          <Passkeys />
          <Diagnostics />
        </div>
      </div>
    </div>
  );
}
