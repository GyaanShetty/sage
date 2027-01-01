"use client";

import { isCalm } from "@/lib/ease";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FileUIPart, UIMessage } from "ai";
import { ArrowUp, Check, Copy, FileText, Mic, NotebookPen, Paperclip, RotateCcw, Square, X } from "lucide-react";
import { asTool, isTool, splitNext, textOf } from "@/core/ask";
import { mathsAloud } from "@/core/maths";
import { Markdown } from "@/features/chat/components/markdown";
import { PlanChecklist, type PlanState } from "@/features/chat/components/plan-checklist";
import { TypingIndicator } from "@/features/chat/components/typing-indicator";
import { useVoice } from "@/features/voice/use-voice";
import { APP_NAME } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { AskFirst, cardFor, Did } from "./cards";
import { shrink, tooMuch } from "./shrink";
import type { useTalk } from "./use-ask";
import "./ask.css";

type Chat = ReturnType<typeof useTalk>;

/** The latest state of a plan it set itself, from the steps in the message. */
function planOf(m: UIMessage): PlanState | null {
  let plan: PlanState | null = null;
  for (const p of m.parts.filter(isTool).map(asTool)) {
    const i = (p.input ?? {}) as { goal?: string; steps?: string[]; stepIndex?: number };
    if (p.type === "tool-set_plan" && i.steps) plan = { goal: i.goal ?? "Plan", steps: i.steps.map((title) => ({ title, done: false })) };
    if (p.type === "tool-complete_step" && plan && typeof i.stepIndex === "number" && plan.steps[i.stepIndex]) plan.steps[i.stepIndex].done = true;
  }
  return plan;
}

const stateOf = (p: ReturnType<typeof asTool>): "busy" | "done" | "failed" | "denied" =>
  p.state === "output-denied" || (p.state === "approval-responded" && p.approval?.approved === false) ? "denied" : p.state === "output-error" ? "failed" : p.state !== "output-available" ? "busy" : (p.output as { ok?: boolean } | null)?.ok === false ? "failed" : "done";

type Seen = { id?: string; summary: string; start: string }[];
function Answer({ m, live, seen, onSay }: { m: UIMessage; live: boolean; seen: () => Seen; onSay: (id: string, yes: boolean) => void }) {
  const out: ReactNode[] = []; let run: { name: string; state: string; error?: string }[] = [];
  const flush = (k: string) => { if (run.length) { out.push(<Did key={`d${k}`} tools={run} />); run = []; } };
  const plan = planOf(m), lastText = m.parts.findLastIndex((p) => p.type === "text");
  m.parts.forEach((part, i) => {
    if (part.type === "text") {
      const text = i === lastText ? splitNext(part.text).body : part.text;
      if (text.trim()) { flush(String(i)); out.push(<Markdown key={i}>{text}</Markdown>); }
    } else if (isTool(part)) {
      const p = asTool(part), name = p.type.slice(5);
      if (name === "set_plan" || name === "complete_step") return;
      if (p.state === "approval-requested" && p.approval) { flush(String(i)); out.push(<AskFirst key={i} tool={name} input={p.input} seen={seen()} onSay={(yes) => onSay(p.approval!.id, yes)} />); return; }
      const state = stateOf(p), card = state === "done" ? cardFor(name, p.input, p.output) : null;
      // Cut off by a closed tab: nothing is still turning.
      if (state === "busy" && !live) return;
      if (card) { flush(String(i)); out.push(<div key={p.toolCallId ?? i}>{card}</div>); }
      else run.push({ name, state, error: p.errorText ?? (p.output as { error?: string } | null)?.error });
    }
  });
  flush("end");
  return <>{plan && <PlanChecklist plan={plan} />}{out}</>;
}

/** What was asked. A line picked off a page is set as a quotation, and pictures as pictures. */
function Asked({ m }: { m: UIMessage }) {
  const text = textOf(m), quote = /^(?:> .*\n?)+/.exec(text)?.[0] ?? "", rest = text.slice(quote.length).trim();
  const sent = rest.split("\n").filter((l) => /^\[a picture was here/.test(l)), said = rest.split("\n").filter((l) => !/^\[a picture was here/.test(l)).join("\n").trim();
  return (
    <>
      {m.parts.filter((p): p is FileUIPart => p.type === "file").map((f, i) => f.mediaType.startsWith("image/")
        // eslint-disable-next-line @next/next/no-img-element -- a picture held in memory, not one with an address
        ? <img key={i} src={f.url} alt={f.filename ?? "Picture"} /> : <span key={i} className="ak-file"><FileText aria-hidden /> {f.filename}</span>)}
      {sent.map((s, i) => <span key={i} className="ak-file"><FileText aria-hidden /> {/: (.+)\]$/.exec(s)?.[1] ?? "picture"}</span>)}
      {quote && <blockquote>{quote.replace(/^> ?/gm, "").trim()}</blockquote>}
      {said && <p>{said}</p>}
    </>
  );
}

function Tools({ m, again }: { m: UIMessage; again: () => void }) {
  const [did, setDid] = useState(""), text = splitNext(textOf(m)).body;
  useEffect(() => { if (!did) return; const t = setTimeout(() => setDid(""), 2500); return () => clearTimeout(t); }, [did]);
  const note = async () => {
    const r = await fetch("/api/note", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: text.replace(/[*#>`_]/g, "").split("\n")[0].slice(0, 80), content: text }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) notifyDataChanged("notes"); setDid(r?.ok ? "note" : "failed");
  };
  return (
    <div className="ak-tools">
      {text && <button onClick={() => void navigator.clipboard.writeText(text).then(() => setDid("copy"), () => setDid("failed"))} aria-label="Copy" title="Copy">{did === "copy" ? <Check aria-hidden /> : <Copy aria-hidden />}</button>}
      {text && <button onClick={() => void note()} aria-label="Keep as a note" title="Keep as a note">{did === "note" ? <Check aria-hidden /> : <NotebookPen aria-hidden />}</button>}
      <button onClick={again} aria-label="Answer again" title="Answer again"><RotateCcw aria-hidden /></button>
      <span role="status">{did === "failed" ? "That didn't save" : did === "note" ? "In your notes" : did === "copy" ? "Copied" : ""}</span>
    </div>
  );
}

/**
 * The talk itself: what was said, what was found, and the box to say more.
 * `blank` is what stands here before anything has been said.
 */
export function Talk({ chat, blank, quote = "", onQuote, draft = "", autoFocus, place = "Ask, or give it a job" }: { chat: Chat; blank: (say: (t: string) => void, typed: number) => ReactNode; quote?: string; onQuote?: (q: string) => void; draft?: string; autoFocus?: boolean; place?: string }) {
  const { messages, sendMessage, status, error, stop, regenerate, clearError, addToolApprovalResponse } = chat;
  const [input, setInput] = useState(draft), [files, setFiles] = useState<FileUIPart[]>([]), [err, setErr] = useState(""), [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), pick = useRef<HTMLInputElement>(null), stuck = useRef(true), aloud = useRef(false);
  const busy = status === "submitted" || status === "streaming";

  const say = (text: string) => {
    const t = text.trim();
    if ((!t && !files.length) || busy) return;
    stuck.current = true;
    const whole = [quote ? quote.split("\n").map((l) => `> ${l}`).join("\n") + "\n" : "", t || (quote ? "What does this mean?" : "What is this?")].join("\n").trim();
    void sendMessage({ text: whole, files });
    setInput(""); setFiles([]); setErr(""); onQuote?.(""); sound.tick();
  };
  const voice = useVoice({ onTranscript: (t) => { aloud.current = true; say(t); } });
  // Asked out loud, answered out loud.
  useEffect(() => {
    const last = messages.at(-1);
    if (status !== "ready" || !aloud.current || last?.role !== "assistant") return;
    aloud.current = false; const t = mathsAloud(splitNext(textOf(last)).body).replace(/[*#`_>]/g, ""); if (t) voice.speak(t);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the answer down, unless somebody has gone back up to read.
  useEffect(() => { const el = box.current; if (el && stuck.current && messages.length) el.scrollTop = el.scrollHeight; }, [messages, status, error]);
  // An answer taller than the box is read from its start, and the question is the start of it.
  useEffect(() => {
    const el = box.current, q = el?.querySelectorAll<HTMLElement>(".ak-q"), last = q?.[q.length - 1];
    if (el && last && status === "ready" && stuck.current && el.scrollHeight - last.offsetTop > el.clientHeight - 14) { el.scrollTo({ top: last.offsetTop - 14, behavior: isCalm() ? "auto" : "smooth" }); }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = field.current; if (el) { el.style.height = "0"; el.style.height = `${Math.min(180, el.scrollHeight)}px`; } }, [input]);
  useEffect(() => { if (autoFocus) field.current?.focus({ preventScroll: true }); }, [autoFocus, quote]);

  const add = async (list: File[]) => {
    setErr("");
    try {
      const more = [...files, ...await Promise.all(list.slice(0, 4).map(shrink))].slice(0, 4);
      if (tooMuch(more)) throw new Error("That is more than can be sent at once. Send them one at a time.");
      setFiles(more); field.current?.focus();
    } catch (e) { setErr((e as Error).message); }
  };

  const seen = (): Seen => messages.flatMap((m) => m.parts.filter(isTool).map(asTool)).flatMap((p) => { const e = (p.output as { events?: Seen } | null | undefined)?.events; return Array.isArray(e) ? e : []; });
  const last = messages.at(-1), next = !busy && last?.role === "assistant" ? splitNext(textOf(last)).next : [];
  const waiting = last?.role === "assistant" && last.parts.some((p) => isTool(p) && asTool(p).state === "approval-requested");
  return (
    <div className={`ak-talk${over ? " over" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); } }}>
      <div className="ak-said" ref={box} onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        <div className="ak-col">
          {!messages.length && blank(say, input.length)}
          {messages.map((m) => (
            <section key={m.id} className={m.role === "user" ? "ak-q" : "ak-a"} aria-label={m.role === "user" ? "You" : APP_NAME}>
              {m.role === "user" ? <Asked m={m} /> : <Answer m={m} live={busy && m === last} seen={seen} onSay={(id, yes) => void addToolApprovalResponse({ id, approved: yes })} />}
              {m.role === "assistant" && m === last && !busy && !waiting && !error && <Tools m={m} again={() => { stuck.current = true; void regenerate({ messageId: m.id }); }} />}
            </section>
          ))}
          {busy && <TypingIndicator phase={status === "streaming" ? "streaming" : "submitted"} />}
          {error && <p className="ak-err" role="alert">{error.message.length < 200 && !/^[{<]|fetch|network/i.test(error.message) ? error.message : "That didn't get through."} <button onClick={() => { clearError(); void regenerate(); }}>Try again</button></p>}
          {next.length > 0 && <div className="ak-next" role="group" aria-label="Ask next">{next.map((n) => <button key={n} onClick={() => say(n)}>{n}</button>)}</div>}
        </div>
      </div>
      <form className="ak-box" onSubmit={(e) => { e.preventDefault(); say(input); }}>
        {quote && <div className="ak-quote"><blockquote>{quote}</blockquote><button type="button" onClick={() => onQuote?.("")} aria-label="Drop the quotation"><X aria-hidden /></button></div>}
        {files.length > 0 && <div className="ak-files">{files.map((f, i) => <span key={i}>{f.mediaType.startsWith("image/")
          // eslint-disable-next-line @next/next/no-img-element -- a picture held in memory
          ? <img src={f.url} alt={f.filename ?? "Picture"} /> : <span className="ak-file"><FileText aria-hidden /> {f.filename}</span>}<button type="button" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={`Drop ${f.filename ?? "it"}`}><X aria-hidden /></button></span>)}</div>}
        {err && <p className="k-err" role="alert">{err}</p>}
        <div className="ak-line-in">
          <button type="button" className="ak-i" onClick={() => pick.current?.click()} aria-label="Add a photo or a PDF" title="Add a photo or a PDF"><Paperclip aria-hidden /></button>
          <input ref={pick} type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void add(l); }} />
          <textarea ref={field} rows={1} value={input} onChange={(e) => setInput(e.target.value)} aria-label={`Message ${APP_NAME}`} placeholder={files.length ? "What should it do with this?" : quote ? "Ask about it" : place}
            onPaste={(e) => { const l = [...e.clipboardData.files]; if (l.length) { e.preventDefault(); void add(l); } }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); say(input); } }} />
          {voice.supported && !busy && <button type="button" className={`ak-i${voice.listening ? " rec" : ""}`} onClick={() => (voice.listening ? voice.stop() : (voice.stopSpeaking(), voice.start()))} aria-label={voice.listening ? "Stop listening" : "Speak"} title="Speak"><Mic aria-hidden /></button>}
          {busy ? <button type="button" className="ak-i go" onClick={() => void stop()} aria-label="Stop" title="Stop"><Square aria-hidden /></button>
            : <button className="ak-i go" disabled={!input.trim() && !files.length} aria-label="Send" title="Send"><ArrowUp aria-hidden /></button>}
        </div>
      </form>
    </div>
  );
}
