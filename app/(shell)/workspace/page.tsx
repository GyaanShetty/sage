import type { Metadata } from "next";
import {
  WorkspaceView,
  type NoteRow,
  type TaskRow,
} from "@/features/workspace/components/workspace-view";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Files, notes and the work in front of you.",
};
export const dynamic = "force-dynamic";

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ tab?: string; note?: string }> }) {
  const { tab, note } = await searchParams;
  const [{ data: tasks }, { data: notes }] = await Promise.all([
    db
      .from("Task")
      .select("id, title, status, priority, dueAt")
      .eq("userId", DEFAULT_USER_ID)
      .neq("status", "cancelled")
      .order("createdAt", { ascending: false })
      .limit(100),
    db
      .from("Note")
      .select("id, kind, title, content, updatedAt")
      .eq("userId", DEFAULT_USER_ID)
      .order("updatedAt", { ascending: false })
      .limit(100),
  ]);
  const rows = (notes ?? []) as NoteRow[];
  // An old one that is not in the latest hundred still opens from a link.
  if (note && !rows.some((n) => n.id === note)) {
    const { data } = await db.from("Note").select("id, kind, title, content, updatedAt").eq("userId", DEFAULT_USER_ID).eq("id", note).maybeSingle();
    if (data) rows.push(data as NoteRow);
  }
  const asked = rows.find((n) => n.id === note);
  const on = asked ? (asked.kind === "journal" ? "journal" : "notes") : tab === "notes" || tab === "journal" ? tab : "tasks";
  return <WorkspaceView tasks={(tasks ?? []) as TaskRow[]} notes={rows} tab={on} note={asked?.id ?? null} />;
}
