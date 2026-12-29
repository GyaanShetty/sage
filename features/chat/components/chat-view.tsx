"use client";

import { Reactor } from "@/components/reactor";
import "../chat.css";
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Mic } from "lucide-react";
import { useVoice } from "@/features/voice/use-voice";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/config";
import { TypingIndicator } from "./typing-indicator";
import { Markdown } from "./markdown";
import { ToolCard } from "./tool-card";
import { PlanChecklist, type PlanState } from "./plan-checklist";
import type { UIMessage as UIMessageType } from "ai";

/** Reconstruct the latest plan state from a message's tool parts. */
function planFromParts(message: UIMessageType): PlanState | null {
  let plan: PlanState | null = null;
  for (const part of message.parts) {
    const p = part as unknown as { type: string; state?: string; input?: unknown; output?: unknown };
    if (p.type === "tool-set_plan" && p.input) {
      const input = p.input as { goal?: string; steps?: string[] };
      if (input.steps) {
        plan = { goal: input.goal ?? "Plan", steps: input.steps.map((title) => ({ title, done: false })) };
      }
    }
    if (p.type === "tool-complete_step" && plan && p.input) {
      const input = p.input as { stepIndex?: number };
      if (typeof input.stepIndex === "number" && plan.steps[input.stepIndex]) {
        plan.steps[input.stepIndex].done = true;
      }
    }
  }
  return plan;
}

const ASKS = [
  "What does today look like?",
  "What is late, and what should go first?",
  "Where did my money go this month?",
  "What moved on the NSE and why?",
];

export function ChatView({
  threadId,
  initialMessages,
  initialAsk,
}: {
  threadId: string;
  initialMessages: UIMessage[];
  initialAsk?: string;
}) {
  const voiceMode = useRef(false);
  const { messages, sendMessage, status } = useChat({
    id: threadId,
    messages: initialMessages,
    transport: new DefaultChatTransport({ api: "/api/chat", body: { threadId } }),
    onFinish: ({ message }) => {
      // A turn just completed → memory extraction may have added facts; nudge
      // the Mind Graph to redraw.
      window.dispatchEvent(new CustomEvent("sage:memory-updated"));
      if (!voiceMode.current) return;
      voiceMode.current = false;
      const text = message.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join(" ");
      if (text) voice.speak(text);
    },
  });

  const voice = useVoice({
    onTranscript: (text) => {
      voiceMode.current = true;
      sendMessage({ text });
    },
  });
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (messages.length) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Palette "Ask" handoff: trailing space means pre-fill only, else auto-send.
  const askHandled = useRef(false);
  useEffect(() => {
    if (!initialAsk || askHandled.current) return;
    askHandled.current = true;
    if (initialAsk.endsWith(" ")) setInput(initialAsk);
    else sendMessage({ text: initialAsk });
    window.history.replaceState(null, "", `/chat?t=${threadId}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAsk]);

  const submit = () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    sendMessage({ text });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-6 py-8">
          {messages.length === 0 && (
            <div className="rt-start">
              <Reactor className="rt-core" level={0.25} kick={input.length} />
              <h1>What do you need?</h1>
              <p>{APP_NAME} already has your tasks, calendar, habits, money and notes to hand.</p>
              <div className="rt-asks">
                {ASKS.map((q) => <button key={q} className="act" onClick={() => sendMessage({ text: q })}>{q}</button>)}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-6">
            <AnimatePresence initial={false}>
              {messages.map((message) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("rt-turn", message.role === "user" ? "rt-query" : "rt-result")}
                >
                  {/* A labelled transcript rather than two people texting:
                      every turn says what it is and who produced it. */}
                  <div className="rail">
                    <span className={message.role === "user" ? "k" : "sig"}>
                      {message.role === "user" ? "You" : APP_NAME}
                    </span>
                    <span className="sep" />
                  </div>
                  {(() => {
                    const plan = planFromParts(message);
                    return plan ? <PlanChecklist plan={plan} /> : null;
                  })()}
                  {message.parts.map((part, i) => {
                    if (part.type === "tool-set_plan" || part.type === "tool-complete_step") {
                      return null; // rendered via PlanChecklist
                    }
                    if (part.type === "text") {
                      return message.role === "assistant" ? (
                        <Markdown key={i}>{part.text}</Markdown>
                      ) : (
                        <span key={i} className="whitespace-pre-wrap">{part.text}</span>
                      );
                    }
                    if (part.type.startsWith("tool-")) {
                      const toolPart = part as unknown as {
                        state: string;
                        output?: unknown;
                      };
                      return (
                        <ToolCard
                          key={i}
                          name={part.type.slice(5)}
                          state={toolPart.state}
                          output={toolPart.output}
                        />
                      );
                    }
                    return null;
                  })}
                </motion.div>
              ))}
            </AnimatePresence>
            {(status === "submitted" || status === "streaming") && (
              <TypingIndicator phase={status === "streaming" ? "streaming" : "submitted"} />
            )}
          </div>
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="rt-foot border-t border-border-glass bg-black/60 backdrop-blur-xl">
        <div className="mx-auto max-w-3xl px-4 py-3 sm:px-6 sm:py-4">
          <div className="rt-composer">
            <span className="rt-caret" aria-hidden="true">&gt;</span>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={1}
              aria-label="Message" placeholder="Ask, or give it a job"
              className="rt-input max-h-40 flex-1 resize-none bg-transparent text-[15px] outline-none"
            />
            {voice.supported && (
              <button
                onClick={() => (voice.listening ? voice.stop() : (voice.stopSpeaking(), voice.start()))}
                aria-label={voice.listening ? "Stop listening" : "Speak"}
                className={cn(
                  "rt-btn",
                  voice.listening ? "rec" : "",
                )}
              >
                <Mic className="size-4" strokeWidth={2} />
              </button>
            )}
            <button
              onClick={submit}
              disabled={!input.trim() || busy}
              aria-label="Send"
              className={cn(
                "rt-btn",
                input.trim() && !busy ? "armed" : "",
              )}
            >
              <ArrowUp className="size-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
