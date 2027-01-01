"use client";

import { Box, PageHead } from "@/components/page";
import "../workspace.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Circle,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { lineNow, offlineStore } from "@/lib/offline";
import { DATA_CHANGED, notifyDataChanged } from "@/lib/live";
import Link from "next/link";
import { EisenhowerMatrix } from "./matrix";

export interface TaskRow {
  id: string;
  title: string;
  status: string;
  priority: number;
  dueAt: string | null;
}
export function WorkspaceView({ tasks }: { tasks: TaskRow[] }) {
  const pending = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const late = pending.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < Date.now()).length;
  return (
    <div className="pg">
      <PageHead title={pending.length ? `${pending.length} open task${pending.length === 1 ? "" : "s"}` : "Nothing open"} facts={[late > 0 && `${late} late`]}>
        <Link className="act" href="/board">Notes are in the brain</Link>
      </PageHead>
      <div className="pg-split"><EisenhowerMatrix /><TasksPanel tasks={tasks} /></div>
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
  useEffect(() => {
    setTasks(initial);
    // The page may be the one kept from yesterday. What has changed since is laid over it.
    if (!lineNow().waiting && navigator.onLine) return;
    let on = true;
    void offlineStore().then((s) => s.tasks(initial)).then((t) => { if (on) setTasks(t); }).catch(() => undefined);
    return () => { on = false; };
  }, [initial]);
  useEffect(() => {
    // Without a connection there is nothing newer to fetch, and asking would reload the page.
    const again = () => { if (navigator.onLine) router.refresh(); };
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
