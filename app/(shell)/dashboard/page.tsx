import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CommandView } from "@/features/dashboard/components/command-view";
import { loadDeck } from "@/features/dashboard/load";
import { HealthBanner } from "@/features/dashboard/components/health-banner";
import { HomeView } from "@/features/home/home-view";
import { LOOK_COOKIE, lookFrom } from "@/lib/look";

/**
 * Two home screens on one address.
 *
 * The field look opens on the picture: everything SAGE holds, drawn, with the
 * instruments and the board under it. The terminal look opens on the wall of
 * thirty panes. The wall was replaced once before and he asked for it back the
 * same day, so it is a choice now and not a casualty.
 */
export const metadata: Metadata = {
  title: "Home",
  description: "Everything SAGE holds and what today looks like.",
};
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  // Decided here rather than in the browser, so nobody pays for loading
  // thirty panes of data they are not going to see.
  if (lookFrom((await cookies()).get(LOOK_COOKIE)?.value) === "field") return <HomeView />;

  const data = await loadDeck();
  return (
    <div>
      {/* Above the wall, because a fault that means no reminder will ever fire
          should not be below thirty panes of readings. It renders nothing at
          all when there is nothing wrong. */}
      <HealthBanner />
      <CommandView {...data} />
    </div>
  );
}
