"use client";

import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { asArray } from "@/lib/as-array";
import { useLive } from "@/lib/live";
import type { TaskRow } from "./components/command-view";

/**
 * The open tasks, kept true.
 *
 * The page arrives with them. After that a task added from the Core, by voice
 * or on another device shows up without a reload.
 */
export function useTasks(initial: TaskRow[]): [TaskRow[], Dispatch<SetStateAction<TaskRow[]>>] {
  const [tasks, setTasks] = useState(initial);
  const first = useRef(true);
  const load = useCallback(async () => {
    if (first.current) { first.current = false; return; }
    const j = await fetch("/api/task", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (j?.ok) setTasks(asArray<TaskRow>(j.data));
  }, []);
  useLive(load, { everyMs: 120_000, scopes: ["tasks"] });
  return [tasks, setTasks];
}
