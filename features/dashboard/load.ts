/** What the dashboard arrives with. The panes fetch the rest for themselves. */
import type { EventRow } from "@/features/dashboard/components/command-view";
import { openTasks } from "@/core/tasks/open";
import { listUpcomingEvents } from "@/infrastructure/integrations/google";

export async function loadDeck() {
  const [tasks, events] = await Promise.all([
    openTasks(),
    listUpcomingEvents(8).catch(() => null) as Promise<EventRow[] | null>,
  ]);
  return { tasks, events };
}
