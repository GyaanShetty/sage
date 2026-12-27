"use client";

import { Box, PageHead } from "@/components/page";
import "../workspace.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSONContent } from "@tiptap/react";
import {
  BookOpen,
  Circle,
  CheckCircle2,
  FileText,
  ListTodo,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DATA_CHANGED, notifyDataChanged } from "@/lib/live";
import { Notes } from "./notes";
import { EisenhowerMatrix } from "./matrix";

export interface TaskRow {
  id: string;
  title: string;
  status: string;
  priority: number;
  dueAt: string | null;
}
export interface NoteRow {
  id: string;
  kind: string;
  title: string;
  content: JSONContent;
  updatedAt: string;
}

export type Tab = "tasks" | "notes" | "journal";

export function WorkspaceView({ tasks, notes: arrived, tab: first, note }: { tasks: TaskRow[]; notes: NoteRow[]; tab: Tab; note: string | null }) {
  const [tab, setTab] = useState<Tab>(first);
  const [notes, setNotes] = useState(arrived);
  const [openId, setOpenId] = useState<string | null>(note);
  // Arriving from a link while already here, or after something was added.
  useEffect(() => { setTab(first); setOpenId(note); }, [first, note]);
  useEffect(() => setNotes((had) => arrived.map((n) => had.find((h) => h.id === n.id && h.id === openId) ?? n)), [arrived]); // eslint-disable-line react-hooks/exhaustive-deps -- the note being edited keeps its own text

  const pending = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const late = pending.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < Date.now()).length;
  const docs = notes.filter((n) => n.kind === "doc").length;
  const days = notes.length - docs;

  return (
    <div className="pg">
      <PageHead title={pending.length ? `${pending.length} open task${pending.length === 1 ? "" : "s"}` : "Nothing open"} facts={[late > 0 && `${late} late`, `${docs} note${docs === 1 ? "" : "s"}`, days > 0 && `${days} journal day${days === 1 ? "" : "s"}`]}>
        <div className="pick" role="group" aria-label="Show">
          {([
            { id: "tasks", label: "Tasks", icon: ListTodo },
            { id: "notes", label: "Notes", icon: FileText },
            { id: "journal", label: "Journal", icon: BookOpen },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button key={id} aria-pressed={tab === id} onClick={() => { setTab(id); setOpenId(null); }}><Icon size={14} aria-hidden /> {label}</button>
          ))}
        </div>
      </PageHead>
      {tab === "tasks" && <div className="pg-split"><EisenhowerMatrix /><TasksPanel tasks={tasks} /></div>}
      {tab !== "tasks" && <Notes key={tab} kind={tab === "notes" ? "doc" : "journal"} notes={notes} setNotes={setNotes} openId={openId} setOpenId={setOpenId} />}
    </div>
  );
}

function TasksPanel({ tasks: initial }: { tasks: TaskRow[] }) {
  const [tasks, setTasks] = useState(initial);
  const [title, setTitle] = useState("");
  const [showDone, setShowDone] = useState(false);
  const router = useRouter();

  // The matrix beside this holds the same tasks, so a change in either is
  // announced and both read again.
  useEffect(() => setTasks(initial), [initial]);
  useEffect(() => {
    const again = () => router.refresh();
    window.addEventListener(DATA_CHANGED, again);
    return () => window.removeEventListener(DATA_CHANGED, again);
  }, [router]);

  const add = async () => {
    const t = title.trim();
    if (!t) return;
    setTitle("");
    const res = await fetch("/api/task", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: t }),
    });
    const { data } = await res.json();
    setTasks((prev) => [{ ...data, status: "todo", dueAt: data.dueAt ?? null }, ...prev]);
    notifyDataChanged("tasks");
  };

  const toggle = async (task: TaskRow) => {
    const status = task.status === "done" ? "todo" : "done";
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status } : t)));
    await fetch(`/api/task/${task.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    notifyDataChanged("tasks");
  };

  const remove = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/task/${id}`, { method: "DELETE" });
    notifyDataChanged("tasks");
  };

  const open = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <Box title="Everything" n={open.length}>
      <input className="fld ws-add" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a task" aria-label="Add a task" />
      <ul className="ws-list">
        {(showDone ? [...open, ...done] : open).map((task) => (
          <li key={task.id} className={cn(task.status === "done" && "done")}>
            <button onClick={() => toggle(task)} aria-label={task.status === "done" ? `Reopen ${task.title}` : `Finish ${task.title}`}>
              {task.status === "done" ? <CheckCircle2 size={16} /> : <Circle size={16} />}
            </button>
            <span>{task.title}</span>
            {task.dueAt && <time dateTime={task.dueAt} className={cn(task.status !== "done" && new Date(task.dueAt).getTime() < Date.now() && "late")}>{new Date(task.dueAt).toLocaleDateString("en-GB", { month: "short", day: "numeric" })}</time>}
            <button onClick={() => remove(task.id)} className="ws-x" aria-label={`Delete ${task.title}`}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      {done.length > 0 && <button type="button" className="act ws-more" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>{showDone ? "Hide" : "Show"} {done.length} finished</button>}
      {tasks.length === 0 && <p className="ws-none">Nothing here. Add one above, or tell SAGE.</p>}
    </Box>
  );
}
