import type { Metadata } from "next";
import { COLUMNS, type AutomationRow } from "@/core/automation/run";
import { hookPath } from "@/core/automation/store";
import { listLinks } from "@/core/connect/store";
import { clockState, readClock } from "@/core/ops/heartbeat";
import { AutomationsView, type AutomationItem } from "@/features/automations/automations-view";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import "@/features/dashboard/command.css";

export const metadata: Metadata = { title: "Automations", description: "When this happens, do that: what SAGE does by itself, and the apps it can send to." };
export const dynamic = "force-dynamic";

type RunRow = { automationId: string; status: "running" | "done" | "failed"; startedAt: string; log: { report?: string; error?: string; artifacts?: NonNullable<AutomationItem["last"]>["artifacts"]; got?: Record<string, string> }[] | null };

export default async function AutomationsPage() {
  const [{ data, error }, links, { data: services }, beats] = await Promise.all([
    db.from("Automation").select(COLUMNS).eq("userId", DEFAULT_USER_ID).order("createdAt", { ascending: false }).limit(60),
    listLinks().catch(() => []),
    db.from("Integration").select("provider, status").eq("userId", DEFAULT_USER_ID),
    readClock().catch(() => []),
  ]);
  const rows = (data ?? []) as AutomationRow[], ids = rows.map((a) => a.id);
  // One question for every automation's latest run, and one for the last day.
  const [{ data: runs }, { data: day }] = ids.length ? await Promise.all([
    db.from("AutomationRun").select("automationId, status, startedAt, log").in("automationId", ids).order("startedAt", { ascending: false }).limit(300),
    db.from("AutomationRun").select("status").in("automationId", ids).gte("startedAt", new Date(Date.now() - 864e5).toISOString()).limit(1000),
  ]) : [{ data: [] }, { data: [] }];
  const latest = new Map<string, RunRow>();
  for (const r of (runs ?? []) as RunRow[]) if (!latest.has(r.automationId)) latest.set(r.automationId, r);
  const automations: AutomationItem[] = rows.map((a) => {
    const r = latest.get(a.id), e = r?.log?.[0];
    return { id: a.id, name: a.name, trigger: a.trigger, workflow: a.workflow, enabled: a.enabled, lastRunAt: a.lastRunAt, hook: hookPath(a.id, a.trigger), last: r ? { status: r.status, at: r.startedAt, report: e?.report, error: e?.error, artifacts: e?.artifacts, got: e?.got && Object.keys(e.got) } : null };
  });
  return <AutomationsView automations={automations} links={links} services={(services ?? []).filter((s) => s.status === "active").map((s) => s.provider as string)} clock={clockState(beats).state} runs24h={day?.length ?? 0} failed24h={(day ?? []).filter((r) => r.status === "failed").length} broken={!!error} />;
}
