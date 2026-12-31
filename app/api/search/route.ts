import { NextResponse } from "next/server";
import { findNotes, noteHref } from "@/core/notes/find";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

export const dynamic = "force-dynamic";

export type SearchKind = "task" | "note" | "memory" | "holding" | "career" | "workout" | "expense" | "research" | "skill" | "file";

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  at?: string | null;
}

/** Escape PostgREST's ILIKE wildcards so a literal % or _ doesn't match everything. */
function escapeLike(q: string): string {
  return q.replace(/[%_\\]/g, (m) => `\\${m}`);
}

/**
 * One search across everything SAGE holds — tasks, notes, memories, holdings,
 * job applications, workouts and expenses. Each source is queried
 * independently and a failure in one never blanks the rest.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (raw.length < 2) return NextResponse.json({ ok: true, data: [] });
  const q = escapeLike(raw);
  const like = `%${q}%`;
  const limit = 6;

  const settle = async <T>(p: PromiseLike<T>): Promise<T | null> => {
    try { return await p; } catch { return null; }
  };

  const [tasks, notes, memories, events] = await Promise.all([
    settle(db.from("Task").select("id, title, status, dueAt")
      .eq("userId", DEFAULT_USER_ID).ilike("title", like).limit(limit)),
    settle(findNotes((text) => text.includes(raw.toLowerCase()), limit).then((data) => ({ data, error: null }))),
    settle(db.from("Memory").select("id, content, createdAt")
      .eq("userId", DEFAULT_USER_ID).ilike("content", like).limit(limit)),
    // Event rows hold holdings, applications, workouts and expenses as JSON,
    // so they're filtered in memory rather than by SQL.
    settle(db.from("Event").select("id, type, payload, createdAt")
      .eq("userId", DEFAULT_USER_ID)
      .in("type", ["portfolio.holding", "career.application", "health.workout", "finance.expense", "research.brief", "skill.node", "file.uploaded"])
      .order("createdAt", { ascending: false }).limit(400)),
  ]);

  const hits: SearchHit[] = [];

  for (const t of tasks?.data ?? []) {
    hits.push({
      kind: "task", id: t.id as string, title: t.title as string,
      subtitle: (t.status as string) + (t.dueAt ? ` · due ${String(t.dueAt).slice(0, 10)}` : ""),
      href: "/workspace", at: t.dueAt as string | null,
    });
  }

  for (const n of notes?.data ?? []) {
    // The line that matched, when it was the body that did.
    const line = n.text.split("\n").find((l) => l.toLowerCase().includes(raw.toLowerCase())) ?? n.text;
    hits.push({
      kind: "note", id: n.id, title: n.title, href: noteHref(n.id), at: n.at,
      subtitle: line.replace(/\s+/g, " ").slice(0, 120) || (n.kind === "journal" ? "journal" : "empty note"),
    });
  }

  for (const m of memories?.data ?? []) {
    const text = String(m.content ?? "");
    hits.push({
      kind: "memory", id: m.id as string,
      title: text.slice(0, 90), subtitle: "memory",
      href: "/memory", at: m.createdAt as string,
    });
  }

  const needle = raw.toLowerCase();
  for (const ev of events?.data ?? []) {
    const p = (ev.payload ?? {}) as Record<string, unknown>;
    const type = ev.type as string;
    const blob = JSON.stringify(p).toLowerCase();
    if (!blob.includes(needle)) continue;

    if (type === "portfolio.holding") {
      hits.push({
        kind: "holding", id: ev.id as string,
        title: String(p.symbol ?? "—"),
        subtitle: `${p.qty ?? 0} @ ${p.avgCost ?? 0}${p.thesis ? ` · ${String(p.thesis).slice(0, 60)}` : ""}`,
        href: "/portfolio", at: ev.createdAt as string,
      });
    } else if (type === "career.application") {
      hits.push({
        kind: "career", id: ev.id as string,
        title: `${p.role ?? "Role"} · ${p.company ?? "—"}`,
        subtitle: String(p.status ?? "applied"),
        href: "/career", at: ev.createdAt as string,
      });
    } else if (type === "health.workout") {
      // Two shapes share this type: sessions logged by hand ({type, minutes,
      // intensity}) and sessions imported from Hevy ({title, exercises,
      // volumeKg}). Reading only the first rendered every imported workout as
      // "Workout · 0 min", which is exactly as useless as it sounds.
      const imported = typeof p.title === "string" && Array.isArray(p.exercises);
      hits.push({
        kind: "workout", id: ev.id as string,
        title: imported
          ? `${p.title} · ${p.minutes ?? 0} min`
          : `${p.type ?? "Workout"} · ${p.minutes ?? 0} min`,
        subtitle: imported
          ? `${Math.round(Number(p.volumeKg) || 0).toLocaleString()}kg · ${(p.exercises as { name?: string }[]).slice(0, 3).map((e) => e.name).filter(Boolean).join(", ")}`
          : String(p.intensity ?? ""),
        href: imported ? "/fitness?see=train" : "/health",
        // Imported sessions carry their real training date; createdAt is only
        // when the CSV happened to be uploaded.
        at: (imported ? (p.at as string) : null) ?? (ev.createdAt as string),
      });
    } else if (type === "research.brief") {
      hits.push({
        kind: "research", id: ev.id as string,
        title: String(p.headline ?? p.topic ?? "Research"),
        subtitle: String(p.topic ?? "").slice(0, 80),
        href: "/morning", at: (p.at as string) ?? (ev.createdAt as string),
      });
    } else if (type === "skill.node") {
      hits.push({
        kind: "skill", id: ev.id as string,
        title: String(p.name ?? "Skill"),
        subtitle: `${p.category ?? ""} · level ${p.level ?? 0}${p.target ? ` → ${p.target}` : ""}`,
        href: "/education", at: ev.createdAt as string,
      });
    } else if (type === "file.uploaded") {
      hits.push({
        kind: "file", id: ev.id as string,
        title: String(p.name ?? "File"),
        subtitle: p.chars ? `${Number(p.chars).toLocaleString()} characters read` : "text could not be read",
        href: "/knowledge", at: (p.uploadedAt as string) ?? (ev.createdAt as string),
      });
    } else if (type === "finance.expense") {
      hits.push({
        kind: "expense", id: ev.id as string,
        title: `${p.merchant ?? "—"} · ₹${p.amount ?? 0}`,
        subtitle: String(p.category ?? ""),
        href: "/budget", at: ev.createdAt as string,
      });
    }
  }

  // Prefix matches first, then whole-word, then the rest; newest wins on ties.
  const score = (h: SearchHit) => {
    const t = h.title.toLowerCase();
    if (t.startsWith(needle)) return 0;
    if (new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(t)) return 1;
    return 2;
  };
  hits.sort((a, b) => score(a) - score(b) || (b.at ?? "").localeCompare(a.at ?? ""));

  const failed = [tasks, notes, memories, events].filter((r) => r === null || r?.error).length;
  return NextResponse.json({ ok: true, data: hits.slice(0, 24), partial: failed > 0 });
}
