"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor, EditorContent, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

interface Patch { title?: string; content?: JSONContent }

/** One note, saved as it is written. */
export function NoteEditor({ noteId, initialTitle, initialContent, onChange }: {
  noteId: string; initialTitle: string; initialContent: JSONContent; onChange?: (p: Patch) => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [state, setState] = useState<"" | "Saving" | "Saved" | "Not saved">("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<Patch>({});

  /** Everything not yet sent, in one request that outlives the page. */
  const flush = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const patch = waiting.current;
    if (!Object.keys(patch).length) return;
    waiting.current = {};
    const body = JSON.stringify(patch);
    // A browser refuses keepalive above 64 KB, so a long note goes without it.
    const r = await fetch(`/api/note/${noteId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body, keepalive: body.length < 60_000 }).catch(() => null);
    if (!r?.ok) waiting.current = { ...patch, ...waiting.current };
    setState(r?.ok ? "Saved" : "Not saved");
  }, [noteId]);

  const save = useCallback((patch: Patch) => {
    waiting.current = { ...waiting.current, ...patch };
    onChange?.(patch);
    setState("Saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  }, [flush, onChange]);

  const saveRef = useRef(save);
  saveRef.current = save;
  const editor = useEditor({
    extensions: [StarterKit],
    content: initialContent,
    immediatelyRender: false,
    editorProps: { attributes: { class: "ws-doc", "aria-label": "Note" } },
    onUpdate: ({ editor }) => saveRef.current({ content: editor.getJSON() }),
  });

  // Leaving, or closing the tab, sends what is still waiting.
  useEffect(() => {
    const go = () => void flush();
    window.addEventListener("pagehide", go);
    return () => { window.removeEventListener("pagehide", go); go(); };
  }, [flush]);

  return (
    <div className="ws-edit">
      <header>
        <input value={title} onChange={(e) => { setTitle(e.target.value); save({ title: e.target.value }); }} placeholder="Untitled" aria-label="Title" />
        <span role="status" className={state === "Not saved" ? "down" : undefined}>{state}</span>
        {state === "Not saved" && <button type="button" className="act" onClick={() => void flush()}>Try again</button>}
      </header>
      <EditorContent editor={editor} />
    </div>
  );
}
