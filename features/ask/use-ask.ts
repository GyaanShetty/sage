"use client";

import { useMemo, useRef } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from "ai";
import { SCOPE, asTool, isTool, trim } from "@/core/ask";
import { capturePage } from "@/features/voice/page-context";
import { notifyDataChanged } from "@/lib/live";

/**
 * One conversation, wherever it is drawn. The side panel and the Chat page are
 * the same thing at two sizes.
 */
export function useTalk({ id, initial, thread, page, onDone }: {
  id: string; initial?: UIMessage[];
  /** The chat it is kept in. May make one, on the first thing said. */
  thread: () => Promise<string | null>;
  /** Send what is on the screen along with the question. */
  page: boolean; onDone?: (m: UIMessage) => void;
}) {
  const held = useRef({ thread, page, onDone }); held.current = { thread, page, onDone };
  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/chat",
    prepareSendMessagesRequest: async ({ messages, trigger, messageId }) => ({
      body: {
        messages: trim(messages), threadId: await held.current.thread(), page: held.current.page ? capturePage() : null,
        ...(trigger === "regenerate-message" && messageId ? { instead: messageId } : {}),
      },
    }),
  }), []);

  return useChat({
    id, messages: initial, transport,
    generateId: () => crypto.randomUUID(),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ message }) => {
      // Whatever it changed is out of date on the page behind it.
      const scopes = new Set(message.parts.filter(isTool).map(asTool).filter((p) => p.state === "output-available" && (p.output as { ok?: boolean } | undefined)?.ok !== false).map((p) => SCOPE[p.type.slice(5)]).filter(Boolean));
      for (const s of scopes) notifyDataChanged(s);
      window.dispatchEvent(new CustomEvent("sage:memory-updated"));
      held.current.onDone?.(message);
    },
  });
}
