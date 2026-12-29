import { proxyFetch } from "@/infrastructure/http/fetch";

/**
 * Running code.
 *
 * SAGE has no sandbox of its own and should not pretend otherwise: executing
 * arbitrary code inside the app's own runtime would hand anything that reaches
 * this endpoint the app's environment, including its keys. So a solution is
 * sent to a public service that runs it in a container of its own.
 *
 * It used to be Piston, whose public address now answers 401 without a key.
 * Wandbox needs none and has the same shape. Go is the exception: Wandbox
 * takes most of a minute over it, so it goes to Go's own playground, which
 * is quick but cannot be given anything to read.
 *
 * Neither is told anything but the code and its input.
 */

const WANDBOX = "https://wandbox.org/api/compile.json";
const GO = "https://play.golang.org/compile";
/** Wandbox lets a loop spin for as long as it is listened to. */
const PATIENCE = 28_000;

export const LANGUAGES = {
  python3: { compiler: "cpython-3.12.16", label: "Python" },
  cpp: { compiler: "gcc-13.2.0", label: "C++" },
  java: { compiler: "openjdk-jdk-21+35", label: "Java" },
  javascript: { compiler: "nodejs-20.17.0", label: "JavaScript" },
  typescript: { compiler: "typescript-5.6.2", label: "TypeScript" },
  golang: { compiler: null, label: "Go" },
  rust: { compiler: "rust-1.95.0", label: "Rust" },
} as const;

export type LangKey = keyof typeof LANGUAGES;

export interface RunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  /** Non-zero means the program itself failed. */
  code: number | null;
  /** Set when the run never happened: a network problem, a rate limit. */
  error?: string;
  /** True when it was stopped rather than finishing. */
  timedOut: boolean;
}

const cut = (s: unknown) => (typeof s === "string" ? s.slice(0, 8000) : "");
const never = (error: string): RunResult => ({ ok: false, stdout: "", stderr: "", code: null, timedOut: false, error });
const spun: RunResult = { ok: false, stdout: "", stderr: "Stopped after 28 seconds. That is usually a loop that never ends.", code: null, timedOut: true };

/** Wandbox saves the file as prog.java, and Java refuses a public class in a file of another name. */
export const forWandbox = (lang: LangKey, source: string) =>
  lang === "java" ? source.replace(/^public\s+(?=(?:(?:final|abstract|sealed)\s+)*(?:class|interface|enum|record)\b)/gm, "") : source;

export function readWandbox(j: Record<string, unknown>): RunResult {
  const code = Number.parseInt(String(j.status ?? ""), 10), stdout = cut(j.program_output), err = cut(j.program_error), compile = cut(j.compiler_error);
  const status = Number.isFinite(code) ? code : null;
  if (j.signal) return { ok: false, stdout, stderr: err || `Stopped by the runner: ${cut(j.signal)}.`, code: status, timedOut: /kill|xcpu/i.test(String(j.signal)) };
  // It never got as far as running, so an empty output would mislead.
  if (status !== 0 && !stdout && !err && compile) return { ok: false, stdout: "", stderr: compile, code: status, timedOut: false };
  return { ok: status === 0, stdout, stderr: err, code: status, timedOut: false };
}

export function readGo(j: Record<string, unknown>): RunResult {
  const say = cut(j.Errors);
  if (/timeout running|process took too long/i.test(say)) return { ...spun, stderr: "Stopped by the runner for taking too long. That is usually a loop that never ends." };
  if (say) return { ok: false, stdout: "", stderr: say, code: 1, timedOut: false };
  const events = Array.isArray(j.Events) ? (j.Events as { Message?: string; Kind?: string }[]) : [];
  const of = (kind: string) => cut(events.filter((e) => e.Kind === kind).map((e) => e.Message ?? "").join(""));
  const code = Number(j.Status ?? 0);
  return { ok: code === 0, stdout: of("stdout"), stderr: of("stderr"), code, timedOut: false };
}

export async function runCode(lang: LangKey, source: string, stdin = ""): Promise<RunResult> {
  const spec = LANGUAGES[lang];
  if (!spec) return never(`Unsupported language: ${lang}`);
  if (!spec.compiler && stdin.trim()) return never("The Go runner cannot be given anything to read. Put the input in the code instead.");

  const signal = AbortSignal.timeout(PATIENCE);
  try {
    const res = spec.compiler
      ? await proxyFetch(WANDBOX, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ compiler: spec.compiler, code: forWandbox(lang, source), stdin }), signal })
      : await proxyFetch(GO, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ version: "2", body: source }).toString(), signal });
    if (res.status === 429) return never("The public runner is busy. Try again in a few seconds.");
    if (!res.ok) return never(`Runner returned ${res.status}.`);
    const j = (await res.json()) as Record<string, unknown>;
    return spec.compiler ? readWandbox(j) : readGo(j);
  } catch (err) {
    if (signal.aborted) return spun;
    return never(`Couldn't reach the runner: ${(err instanceof Error ? err.message : String(err)).slice(0, 120)}`);
  }
}
