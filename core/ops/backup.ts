import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { listRepoPath, putRepoFile, readRepoFile, repoVisibility } from "@/infrastructure/integrations/github";

/**
 * A copy of everything, somewhere else.
 *
 * Every note, memory, workout, trade, decision and journal entry in SAGE lives
 * in one Supabase free project. That plan has no point-in-time recovery and
 * pauses after a week of inactivity. One bad migration, one mis-click in the
 * dashboard, one project deleted, and there is no version of this that comes
 * back — which makes it the only genuinely unrecoverable failure in the whole
 * system. Everything else here is a feature; this is insurance.
 *
 * Two rules shape the design:
 *
 *   1. It leaves the building. A backup inside the database it is backing up
 *      is not a backup. It goes to a private GitHub repo — free, versioned,
 *      already reachable — and can also be downloaded straight from Settings so
 *      it works before any of that is configured.
 *   2. Restore is boring and additive. It upserts by primary key and never
 *      deletes, so running it twice is harmless and running it by accident
 *      cannot destroy newer data.
 */

/**
 * Tables in dependency order — parents before children.
 *
 * The order matters only for restore: inserting a Message whose Thread does
 * not exist yet fails on the foreign key. Backing up is order-independent, but
 * one list serving both means restore cannot drift out of step with backup.
 */
export const TABLES = [
  "User",
  "Integration",
  "Thread",
  "Message",
  "Memory",
  "Source",
  "Chunk",
  "Project",
  "Note",
  "Task",
  "AgentRun",
  "AgentStep",
  "Automation",
  "AutomationRun",
  "Reminder",
  "Event",
] as const;

export type TableName = (typeof TABLES)[number];

export interface BackupFile {
  sage: "backup";
  version: 1;
  takenAt: string;
  userId: string;
  counts: Record<string, number>;
  /** Tables that hit the row ceiling — their data is partial, and says so. */
  truncated: string[];
  /** Tables that could not be read at all, and why. Absent from older files. */
  failed?: Record<string, string>;
  tables: Record<string, Record<string, unknown>[]>;
}

/**
 * Rows per table. Generous, but not unbounded: this has to serialise in one
 * function invocation, and an unbounded read of Event on a bad day would blow
 * the memory limit and produce nothing at all — the worst outcome for a backup.
 */
const MAX_ROWS = 20_000;
const PAGE = 1000;

/**
 * Rows that must not leave in a backup.
 *
 * API keys are stored encrypted, and the secret that decrypts them is not in
 * the database — so shipping them would be safe in theory. In practice it
 * would mean a copy of live credentials sitting in a GitHub repo forever,
 * defended by one environment variable never being leaked at the same time.
 * The cost of leaving them out is re-pasting a key after a restore, which
 * takes thirty seconds. That is not a close call.
 *
 * The Integration table's OAuth tokens are a different matter: they are
 * refresh tokens SAGE cannot ask him to retype, and losing them means
 * reconnecting Google by hand — so those stay, and are the reason BACKUP_REPO
 * is checked for being private on every single run.
 */
const NEVER_BACKED_UP = new Set(["ops.apikeys", "ops.connection"]);

function redact(table: string, rows: Record<string, unknown>[]): Record<string, unknown>[] {
  if (table !== "Event") return rows;
  return rows.filter((r) => !NEVER_BACKED_UP.has(String(r.type)));
}

/**
 * Rows that are exhaust, not record.
 *
 * A ceiling of twenty thousand rows is only safe if what fills it is worth
 * keeping. It was not: calendar nudges and the markers saying they had fired
 * came to nearly eighty thousand rows, and with no ordering on the read, which
 * twenty thousand survived was up to Postgres. A year of workouts could have
 * been left out to make room for "Algorithms in 15 minutes".
 *
 * Everything here is either regenerated from its source or a note that
 * something already happened.
 */
const EXHAUST_EVENTS = ["reminder.fired", "notify.sent", "anticipate.warned", "debrief.played", "ops.job", "ops.clock"];
const PREP_MARKER = "%⟨prep:%";

async function dumpTable(table: string): Promise<{ rows: Record<string, unknown>[]; truncated: boolean; error?: string }> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    let q = db.from(table).select("*");
    if (table === "Event") q = q.not("type", "in", `(${EXHAUST_EVENTS.map((t) => `"${t}"`).join(",")})`);
    if (table === "Reminder") q = q.not("text", "like", PREP_MARKER);
    // Ordered, or pages drawn from a table that is being written to can repeat
    // one row and miss another.
    const { data, error } = await q.order("id").range(from, from + PAGE - 1);
    // Unreadable must not abort the run, and must not pass for empty either.
    if (error) return { rows, truncated: false, error: error.message };
    rows.push(...redact(table, (data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

/** Everything, as one object. */
export async function exportAll(): Promise<BackupFile> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};
  const truncated: string[] = [];
  const failed: Record<string, string> = {};

  // Deliberately sequential. Sixteen parallel full-table reads against a free
  // Postgres instance is how you get a connection-pool error instead of a
  // backup, and nothing is waiting on this.
  for (const table of TABLES) {
    const { rows, truncated: cut, error } = await dumpTable(table);
    tables[table] = rows;
    counts[table] = rows.length;
    if (cut) truncated.push(table);
    if (error) failed[table] = error;
  }

  return {
    sage: "backup",
    version: 1,
    takenAt: new Date().toISOString(),
    userId: DEFAULT_USER_ID,
    counts,
    truncated,
    failed,
    tables,
  };
}

export interface BackupResult {
  ok: boolean;
  takenAt: string;
  rows: number;
  bytes: number;
  counts: Record<string, number>;
  truncated: string[];
  /** Where it went, when it went anywhere. */
  url?: string;
  error?: string;
}

/**
 * Take a backup and push it to the configured repo.
 *
 * One file per day rather than per run: several backups on the same day
 * overwrite each other, and GitHub keeps every version in the commit history
 * anyway, so nothing is lost and the folder stays readable years from now.
 */
export async function runBackup(): Promise<BackupResult> {
  // Asked before the export, not after it: reading the whole database to find
  // out there is nowhere to put it is what this did every night.
  if (!process.env.BACKUP_REPO) {
    return {
      ok: false, takenAt: new Date().toISOString(), rows: 0, bytes: 0, counts: {}, truncated: [],
      error: "No BACKUP_REPO set — set it to a private owner/repo to store backups off-site.",
    };
  }

  const file = await exportAll();
  const json = JSON.stringify(file);
  const rows = Object.values(file.counts).reduce((a, n) => a + n, 0);
  const base: BackupResult = {
    ok: false,
    takenAt: file.takenAt,
    rows,
    bytes: json.length,
    counts: file.counts,
    truncated: file.truncated,
  };

  const repo = process.env.BACKUP_REPO;

  // Never write a life's worth of private data into a public repo, whatever
  // the setting says. This is checked every run, because a repo can be flipped
  // to public long after it was configured.
  const visibility = await repoVisibility(repo);
  if (visibility === null) return { ...base, error: `Can't see ${repo} — check the name and that GITHUB_TOKEN has repo scope.` };
  if (visibility === "public") return { ...base, error: `${repo} is public. Refusing to write your data there — make it private first.` };

  const day = file.takenAt.slice(0, 10);
  const put = await putRepoFile(repo, `backups/${day}.json`, json, `SAGE backup ${day} — ${rows} rows`);
  if (!put.ok) return { ...base, error: put.error };

  // Half a backup is still worth having off-site, and is not a backup. It is
  // uploaded, and not recorded as a success.
  const unread = Object.entries(file.failed ?? {});
  if (unread.length) {
    return { ...base, url: put.url, error: `Saved, but could not read ${unread.map(([t, e]) => `${t} (${e})`).join(", ")}.` };
  }

  await recordBackup({ ...base, ok: true, url: put.url });
  return { ...base, ok: true, url: put.url };
}

const LOG_TYPE = "ops.backup";

async function recordBackup(result: BackupResult): Promise<void> {
  await db.from("Event").insert({
    id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: LOG_TYPE,
    payload: { takenAt: result.takenAt, rows: result.rows, bytes: result.bytes, url: result.url ?? null },
  }).then(() => undefined, () => undefined);
}

/** The last backup, so the UI can say how long the data has been at risk. */
export async function lastBackup(): Promise<{ takenAt: string; rows: number; url: string | null; ageDays: number } | null> {
  const { data } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", LOG_TYPE)
    .order("createdAt", { ascending: false }).limit(1).maybeSingle();
  const p = data?.payload as { takenAt?: string; rows?: number; url?: string } | undefined;
  if (!p?.takenAt) return null;
  return {
    takenAt: p.takenAt,
    rows: p.rows ?? 0,
    url: p.url ?? null,
    ageDays: Math.floor((Date.now() - new Date(p.takenAt).getTime()) / 86_400_000),
  };
}

export interface RestoreResult { ok: boolean; restored: Record<string, number>; errors: string[] }

/**
 * Put a backup back.
 *
 * Upsert by id, never delete. A restore that removed rows absent from the file
 * would turn "I restored last week's backup" into "I deleted this week's work",
 * and the moment you reach for a restore is exactly the moment you cannot
 * afford a second mistake. Anything newer than the file simply survives it.
 */
export async function restoreBackup(file: BackupFile): Promise<RestoreResult> {
  const restored: Record<string, number> = {};
  const errors: string[] = [];

  if (file?.sage !== "backup" || !file.tables) {
    return { ok: false, restored, errors: ["That file is not a SAGE backup."] };
  }

  // Parents first: a Message whose Thread has not been restored yet fails on
  // the foreign key, and would be silently lost if the order were arbitrary.
  for (const table of TABLES) {
    const rows = file.tables[table];
    if (!Array.isArray(rows) || rows.length === 0) continue;

    let done = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const { error } = await db.from(table).upsert(chunk, { onConflict: "id" });
      if (error) { errors.push(`${table}: ${error.message}`); break; }
      done += chunk.length;
    }
    restored[table] = done;
  }

  return { ok: errors.length === 0, restored, errors };
}

/* ── would it actually restore? ──────────────────────────────────────────── */

/** Which column of a table points at which other table, from the schema. */
export const REFERENCES: [table: string, column: string, parent: string][] = [
  ["Thread", "projectId", "Project"], ["Message", "threadId", "Thread"],
  ["Source", "projectId", "Project"], ["Chunk", "sourceId", "Source"],
  ["Note", "projectId", "Project"], ["Task", "projectId", "Project"],
  ["AgentStep", "runId", "AgentRun"], ["AutomationRun", "automationId", "Automation"],
];

export interface Inspection { ok: boolean; rows: number; takenAt: string | null; problems: string[] }

/**
 * Read a backup the way a restore would, and say what would go wrong.
 *
 * A backup nobody has ever opened is a hope. This does everything short of
 * writing it back: the shape restoreBackup demands, counts that match the rows
 * beside them, ids that can be upserted on, and every foreign key landing on a
 * row that is in the same file.
 */
export function inspectBackup(file: unknown): Inspection {
  const f = file as Partial<BackupFile> | null;
  if (!f || f.sage !== "backup" || !f.tables || typeof f.tables !== "object") {
    return { ok: false, rows: 0, takenAt: null, problems: ["That file is not a SAGE backup."] };
  }

  const problems: string[] = [];
  const ids = new Map<string, Set<string>>();
  let rows = 0;

  for (const table of TABLES) {
    const list = f.tables[table];
    if (!Array.isArray(list)) { problems.push(`${table} is missing from the file.`); continue; }
    rows += list.length;

    const seen = new Set<string>();
    let nameless = 0;
    for (const r of list) {
      if (typeof r?.id === "string") seen.add(r.id);
      else nameless++;
    }
    ids.set(table, seen);
    if (nameless) problems.push(`${table} has ${nameless} row${nameless === 1 ? "" : "s"} without an id.`);
    if (seen.size + nameless < list.length) problems.push(`${table} repeats ${list.length - nameless - seen.size} id(s).`);
    if ((f.counts?.[table] ?? list.length) !== list.length) {
      problems.push(`${table} says ${f.counts?.[table]} rows and holds ${list.length}.`);
    }
  }

  // A restore fails on the first row whose parent is not there, and takes the
  // rest of its chunk of five hundred with it.
  const orphans = (table: string, column: string, parent: string) =>
    (f.tables?.[table] ?? []).filter((r) => r?.[column] != null && !ids.get(parent)?.has(String(r[column]))).length;
  for (const [table, column, parent] of REFERENCES) {
    const n = orphans(table, column, parent);
    if (n) problems.push(`${n} ${table} row${n === 1 ? "" : "s"} point at a ${parent} that is not in the file.`);
  }
  for (const table of TABLES) {
    if (table === "User") continue;
    const n = orphans(table, "userId", "User");
    if (n) problems.push(`${n} ${table} row${n === 1 ? "" : "s"} belong to a user that is not in the file.`);
  }

  const leaked = (f.tables.Event ?? []).filter((r) => NEVER_BACKED_UP.has(String(r?.type))).length;
  if (leaked) problems.push("Stored API keys are in this file. They should never leave the database.");

  for (const t of f.truncated ?? []) problems.push(`${t} was cut off at ${MAX_ROWS.toLocaleString()} rows.`);
  for (const [t, e] of Object.entries(f.failed ?? {})) problems.push(`${t} could not be read: ${e}`);

  return { ok: problems.length === 0, rows, takenAt: typeof f.takenAt === "string" ? f.takenAt : null, problems };
}

const DRILL_TYPE = "ops.drill";

export interface Drill extends Inspection { at: string; path: string }

/** Fetch the newest backup back from GitHub and inspect that, not a fresh one. */
export async function drillBackup(): Promise<Drill | { ok: false; error: string }> {
  const repo = process.env.BACKUP_REPO;
  if (!repo) return { ok: false, error: "No BACKUP_REPO set, so there is no backup to test." };

  const files = await listRepoPath(repo, "backups");
  const newest = (files ?? []).filter((f) => /\d{4}-\d{2}-\d{2}\.json$/.test(f.path)).map((f) => f.path).sort().at(-1);
  if (!newest) return { ok: false, error: `Nothing in ${repo}/backups yet.` };

  const text = await readRepoFile(repo, newest);
  if (!text) return { ok: false, error: `Could not download ${newest}.` };

  let parsed: unknown = null;
  try { parsed = JSON.parse(text); } catch { /* inspectBackup says what it is not */ }

  const drill: Drill = { ...inspectBackup(parsed), at: new Date().toISOString(), path: newest };
  await db.from("Event").insert({
    id: crypto.randomUUID(), userId: DEFAULT_USER_ID, type: DRILL_TYPE,
    payload: { ...drill, problems: drill.problems.slice(0, 12) },
  });
  return drill;
}

export async function lastDrill(): Promise<Drill | null> {
  const { data } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", DRILL_TYPE)
    .order("createdAt", { ascending: false }).limit(1).maybeSingle();
  return (data?.payload as Drill) ?? null;
}
