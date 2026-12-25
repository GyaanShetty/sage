import type { Metadata } from "next";
import { SettingsView } from "@/features/settings/components/settings-view";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export const metadata: Metadata = {
  title: "Settings",
  description: "Connections, keys, voice and everything SAGE needs to run.",
};
export const dynamic = "force-dynamic";

/** Provider → its status. Three states, because "signed out by itself" and
 *  "never connected" call for different words. */
async function connections(): Promise<Record<string, string>> {
  const { data } = await db
    .from("Integration")
    .select("provider, status")
    .eq("userId", DEFAULT_USER_ID);
  return Object.fromEntries((data ?? []).map((r) => [r.provider as string, r.status as string]));
}

export default async function SettingsPage() {
  const status = await connections();
  return (
    <SettingsView
      googleConnected={status.google === "active"}
      googleConfigured={!!process.env.GOOGLE_OAUTH_CLIENT_ID}
      spotifyConnected={status.spotify === "active"}
      spotifyConfigured={!!process.env.SPOTIFY_CLIENT_ID}
      ticktickConnected={status.ticktick === "active"}
      ticktickConfigured={!!process.env.TICKTICK_CLIENT_ID}
      expired={Object.keys(status).filter((p) => status[p] === "expired")}
    />
  );
}
