"use client";

import { Box, PageHead } from "@/components/page";
import "../workspace.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSONContent } from "@tiptap/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Circle,
  CheckCircle2,
  FileText,
  ListTodo,
  Loader2,
  Plus,
  Trash2,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DATA_CHANGED, notifyDataChanged } from "@/lib/live";
import { fadeRise } from "@/lib/motion";
import { GlassPanel } from "@/components/ui/glass-panel";
import { NoteEditor } from "./note-editor";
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

type Tab = "tasks" | "notes" | "journal";

export function WorkspaceView({ tasks, notes }: { tasks: TaskRow[]; notes: NoteRow[] }) {
  const [tab, setTab] = useState<Tab>("tasks");
  const [openNote, setOpenNote] = useState<NoteRow | null>(null);
  const [journal, setJournal] = useState<NoteRow | null>(null);
  const [loadingJournal, setLoadingJournal] = useState(false);
  const router = useRouter();
  const pending = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const openCount = pending.length;
  const late = pending.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < Date.now()).length;
  const docs = notes.filter((n) => n.kind === "doc").length;

  const openJournal = async () => {
    setTab("journal");
    if (journal) return;
    setLoadingJournal(true);
    const res = await fetch("/api/note", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ journal: true }),
    });
    const { data } = await res.json();
    setJournal(data);
    setLoadingJournal(false);
  };

  const newNote = async () => {
    const res = await fetch("/api/note", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const { data } = await res.json();
    setOpenNote(data);
    router.refresh();
  };

  return (
    <div className="pg">
        <PageHead title={openCount ? `${openCount} open task${openCount === 1 ? "" : "s"}` : "Nothing open"} facts={[late > 0 && `${late} late`, `${docs} note${docs === 1 ? "" : "s"}`]}>
          <div className="pick" role="group" aria-label="Show">
            {([
              { id: "tasks", label: "Tasks", icon: ListTodo },
              { id: "notes", label: "Notes", icon: FileText },
              { id: "journal", label: "Journal", icon: BookOpen },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button key={id} aria-pressed={tab === id} onClick={() => (id === "journal" ? openJournal() : (setTab(id), setOpenNote(null)))}>
                <Icon size={14} aria-hidden /> {label}
              </button>
            ))}
          </div>
        </PageHead>

        <div>
          <AnimatePresence mode="wait">
            {tab === "tasks" && (
              <motion.div key="tasks" variants={fadeRise} initial="hidden" animate="visible" exit={{ opacity: 0 }}>
                <div className="pg-split"><EisenhowerMatrix /><TasksPanel tasks={tasks} /></div>
              </motion.div>
            )}
            {tab === "notes" && !openNote && (
              <motion.div key="notes" variants={fadeRise} initial="hidden" animate="visible" exit={{ opacity: 0 }}>
                <div className="pg-cards">
                  <button
                    onClick={newNote}
                    className="flex h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-glass text-subtle transition-colors hover:border-border-glass-strong hover:text-foreground"
                  >
                    <Plus className="size-5" />
                    <span className="text-sm">New note</span>
                  </button>
                  {notes
                    .filter((n) => n.kind === "doc")
                    .map((note) => (
                      <motion.button
                        key={note.id}
                        whileHover={{ y: -2 }}
                        onClick={() => setOpenNote(note)}
                        className="text-left"
                      >
                        <GlassPanel className="h-32 p-4 transition-colors hover:border-border-glass-strong">
                          <p className="line-clamp-2 text-sm font-medium">{note.title}</p>
                          <p className="mt-1.5 text-xs text-subtle">
                            {new Date(note.updatedAt).toLocaleDateString()}
                          </p>
                        </GlassPanel>
                      </motion.button>
                    ))}
                </div>
              </motion.div>
            )}
            {tab === "notes" && openNote && (
              <motion.div key={openNote.id} variants={fadeRise} initial="hidden" animate="visible" exit={{ opacity: 0 }}>
                <button
                  onClick={() => {
                    setOpenNote(null);
                    router.refresh();
                  }}
                  className="mb-4 flex items-center gap-1.5 text-sm text-muted hover:text-foreground"
                >
                  <ArrowLeft className="size-4" /> All notes
                </button>
                <NoteEditor
                  noteId={openNote.id}
                  initialTitle={openNote.title}
                  initialContent={openNote.content}
                />
              </motion.div>
            )}
            {tab === "journal" && (
              <motion.div key="journal" variants={fadeRise} initial="hidden" animate="visible" exit={{ opacity: 0 }}>
                {loadingJournal || !journal ? (
                  <div className="flex justify-center py-16">
                    <Loader2 className="size-5 animate-spin text-accent" />
                  </div>
                ) : (
                  <NoteEditor
                    key={journal.id}
                    noteId={journal.id}
                    initialTitle={journal.title}
                    initialContent={journal.content}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
    </div>
  );
}

function TasksPanel({ tasks: initial }: { tasks: TaskRow[] }) {
  const [tasks, setTasks] = useState(initial);
  const [title, setTitle] = useState("");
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
        {[...open, ...done].map((task) => (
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
      {tasks.length === 0 && <p className="ws-none">Nothing here. Add one above, or tell SAGE.</p>}
    </Box>
  );
}
