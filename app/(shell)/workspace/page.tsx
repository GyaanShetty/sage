import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkspaceView, type TaskRow } from "@/features/workspace/components/workspace-view";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export const metadata: Metadata = {
  title: "Workspace",
  description: "The work in front of you.",
};
export const dynamic = "force-dynamic";

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ tab?: string; note?: string }> }) {
  const { tab, note } = await searchParams;
  // Notes used to live here, and old links still say so.
  if (note) redirect(`/board?n=${encodeURIComponent(note)}`);
  if (tab === "notes") redirect("/board");
  if (tab === "journal") redirect("/board?today=1");
  const { data: tasks } = await db
    .from("Task")
    .select("id, title, status, priority, dueAt")
    .eq("userId", DEFAULT_USER_ID)
    .neq("status", "cancelled")
    .order("createdAt", { ascending: false })
    .limit(100);
  return <WorkspaceView tasks={(tasks ?? []) as TaskRow[]} />;
}
