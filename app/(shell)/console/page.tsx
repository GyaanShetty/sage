import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CommandView } from "@/features/dashboard/components/command-view";
import { loadDeck } from "@/features/dashboard/load";
import { HomeView } from "@/features/home/home-view";
import { LOOK_COOKIE, lookFrom } from "@/lib/look";

/**
 * The live console, which was home until the life screen took the address.
 *
 * Two of them, chosen by the look: the field look opens on the picture with
 * the instruments under it, and the terminal on the console and the wall.
 */
export const metadata: Metadata = {
  title: "Console",
  description: "Every feed and pane at once.",
};
export const dynamic = "force-dynamic";

export default async function ConsolePage() {
  // Decided here rather than in the browser, so nobody pays for loading
  // thirty panes of data they are not going to see.
  if (lookFrom((await cookies()).get(LOOK_COOKIE)?.value) === "field") return <HomeView />;

  const data = await loadDeck();
  return <div><CommandView {...data} /></div>;
}
