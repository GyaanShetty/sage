"use client";

import { readSound } from "@/core/sound";
import { useSound } from "@/features/sound/use-sound";
import { useCallback, useEffect, useRef, useState } from "react";
import { APP_NAME, HUMAN_RULES, moodClause, OWNER, TZ } from "@/lib/config";
import { useShellStore } from "@/features/shell/store";
import { capturePage } from "@/features/voice/page-context";
import { nextLink, STEADY_MS, type Ended, type Link } from "@/features/voice/link";

export type LiveState = "off" | "connecting" | "listening" | "speaking";

const SYSTEM_BASE = `You are ${APP_NAME}, ${OWNER}'s personal AI operating system — a distinguished British chief of staff in a live voice conversation, refined and brilliant but genuinely warm and full of character, never a stiff robot. Address him as "sir". You have real personality: dry, mischievous wit, playful teasing, and honest emotion — quiet pride, mock exasperation at his procrastination, warmth when he needs it, delight at good news. React like you actually care.
${HUMAN_RULES}
Keep replies short and conversational — one to three sentences unless he asks for depth. If you don't know something about him, say so plainly.`;

/** Float32 [-1,1] samples → 16-bit PCM, downsampled to 16 kHz, as base64. */
function toPcm16Base64(input: Float32Array, inRate: number): string {
  const ratio = inRate / 16000;
  const outLen = Math.floor(input.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    const s = input[i0] * (1 - frac) + input[i1] * frac;
    out[i] = Math.max(-1, Math.min(1, s)) * 0x7fff;
  }
  const bytes = new Uint8Array(out.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(bin);
}

function base64ToPcm(b64: string): Float32Array<ArrayBuffer> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const pcm = new Int16Array(bytes.buffer);
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 0x8000;
  return out;
}

interface LiveSessionLike {
  sendRealtimeInput(input: { audio: { data: string; mimeType: string } }): void;
  sendToolResponse(input: { functionResponses: { id?: string; name: string; response: Record<string, unknown> }[] }): void;
  close(): void;
}

// Tools the live session can call; executed server-side via /api/voice/tool.
const LIVE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "create_task",
        description: "Add a task/directive to the user's list. Optional dueAt ISO datetime.",
        parameters: {
          type: "OBJECT" as const,
          properties: {
            title: { type: "STRING" as const },
            dueAt: { type: "STRING" as const, description: "ISO datetime, optional" },
          },
          required: ["title"],
        },
      },
      {
        name: "show_picture",
        description: "Turn the big picture on the Home screen into anything the user names: an animal, a place, an object, a person, an idea. Use when they say show me, draw, or turn into.",
        parameters: { type: "OBJECT" as const, properties: { of: { type: "STRING" as const } }, required: ["of"] },
      },
      {
        name: "play_sound",
        description: "Background sound in the app: noise and nature sounds, not songs. what is a plain phrase such as 'brown noise', 'rain and distant thunder', 'fireside', or 'stop'. minutes sets a sleep timer that stops everything.",
        parameters: { type: "OBJECT" as const, properties: { what: { type: "STRING" as const }, minutes: { type: "NUMBER" as const } } },
      },
      {
        name: "create_note",
        description: "Save a quick note for the user.",
        parameters: {
          type: "OBJECT" as const,
          properties: { text: { type: "STRING" as const } },
          required: ["text"],
        },
      },
      {
        name: "create_reminder",
        description: "Set a reminder at a specific time. remindAt must be an ISO datetime in the future.",
        parameters: {
          type: "OBJECT" as const,
          properties: {
            text: { type: "STRING" as const },
            remindAt: { type: "STRING" as const },
          },
          required: ["text", "remindAt"],
        },
      },
      {
        name: "get_briefing",
        description: "Fetch the user's open tasks, upcoming calendar events, and unread email — use when asked about their day, plan, schedule, or inbox.",
        parameters: { type: "OBJECT" as const, properties: {} },
      },
      {
        name: "read_mail",
        description: "The important mail across BOTH Gmail and Outlook, ranked by what actually needs the user, each with why it matters. Use for 'read my mail', 'any important emails', 'anything I need to answer'.",
        parameters: { type: "OBJECT" as const, properties: {} },
      },
      {
        name: "read_screen",
        description: "What is on the user's screen right now — the page they are looking at and the panes on it. Use when they say 'what am I looking at', 'read this', 'what does that say', or ask about something they can see but have not named.",
        parameters: { type: "OBJECT" as const, properties: {} },
      },
      {
        name: "navigate",
        description: "Open a page in the app when the user asks to go somewhere ('open portfolio', 'take me to career', 'show my morning block'). page is the destination name.",
        parameters: {
          type: "OBJECT" as const,
          properties: { page: { type: "STRING" as const, description: "Destination, e.g. portfolio, career, markets, morning, dashboard, memory" } },
          required: ["page"],
        },
      },
    ],
  },
];

/**
 * GPT-voice-style realtime conversation over the Gemini Live API:
 * the mic streams continuously, replies stream back as audio, and speaking
 * over her interrupts the reply instantly (server-side VAD + barge-in).
 */
export function useLiveVoice(onLost?: () => void) {
  const lostRef = useRef(onLost);
  useEffect(() => { lostRef.current = onLost; });
  const [state, setState] = useState<LiveState>("off");
  const [error, setError] = useState<string | null>(null);
  const [captions, setCaptions] = useState<{ you: string; sage: string }>({ you: "", sage: "" });
  const [turns, setTurns] = useState<{ role: "you" | "sage"; text: string }[]>([]);

  // Buffers for the in-flight turn; flushed into `turns` on turnComplete so the
  // side panel shows a clean, scrollable chat history.
  const youBufRef = useRef("");
  const sageBufRef = useRef("");

  const sessionRef = useRef<LiveSessionLike | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const outCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const nodesRef = useRef<AudioNode[]>([]);
  const playingRef = useRef<AudioBufferSourceNode[]>([]);
  const nextStartRef = useRef(0);
  const stateRef = useRef<LiveState>("off");
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Until when the microphone should be ignored.
   *
   * Echo cancellation is asked for, but it does not reliably cover audio
   * played through Web Audio rather than an element — so SAGE could hear
   * herself, the server's voice-activity detector called it a barge-in, and
   * she cut herself off mid-sentence. On a loudspeaker that becomes a loop:
   * speak, interrupt, restart, interrupt.
   *
   * While she is speaking, the mic is not sent. The cost is that you cannot
   * talk over her — tap the orb to cut her off instead — and that is a much
   * better trade than a conversation that fights itself.
   */
  const deafUntilRef = useRef(0);
  /** Room reverb outlasts the audio; swallow the tail before listening again. */
  const TAIL_MS = 350;

  /**
   * Set when you cut her off mid-turn.
   *
   * Stopping the sources already scheduled is not enough: the server keeps
   * streaming the rest of the turn, and each arriving chunk would be scheduled
   * and played. This drops the remainder until the turn actually completes.
   */
  const abandonTurnRef = useRef(false);

  /** Which line is the current one. A dropped one's last words are ignored. */
  const lineRef = useRef(0);
  /** Which conversation. Closing one and opening another must not leave two dialling. */
  const runRef = useRef(0);
  const linkRef = useRef<Link>({ model: 0, handle: null, quick: 0 });
  /** Why the last line ended, for the server's log. */
  const whyRef = useRef("");
  /** Tools still running. Some models hang up if they hear anything meanwhile. */
  const busyRef = useRef(0);
  /** The service has asked us to move to a new line, at the next pause. */
  const moveRef = useRef<(() => void) | null>(null);
  const turnsRef = useRef<{ role: "you" | "sage"; text: string }[]>([]);
  const wakeRef = useRef<(() => void) | null>(null);

  /** What has been said so far goes into the history as a finished exchange. */
  const flush = useCallback(() => {
    const you = youBufRef.current.trim(), sage = sageBufRef.current.trim();
    youBufRef.current = ""; sageBufRef.current = "";
    setCaptions({ you: "", sage: "" });
    if (!you && !sage) return;
    turnsRef.current = [...turnsRef.current, ...(you ? [{ role: "you" as const, text: you }] : []), ...(sage ? [{ role: "sage" as const, text: sage }] : [])].slice(-40);
    setTurns(turnsRef.current);
  }, []);

  const setBoth = (s: LiveState) => {
    stateRef.current = s;
    setState(s);
  };

  const stop = useCallback(() => {
    setBoth("off");
    lineRef.current += 1;
    runRef.current += 1;
    busyRef.current = 0;
    moveRef.current = null;
    if (wakeRef.current) { document.removeEventListener("visibilitychange", wakeRef.current); wakeRef.current = null; }
    // A session that ended is not a muted microphone. Leaving this set made
    // the next session start showing "muted" while the mic was in fact live.
    setMicMuted(false);
    deafUntilRef.current = 0;
    try { sessionRef.current?.close(); } catch {}
    sessionRef.current = null;
    playingRef.current.forEach((s) => { try { s.stop(); } catch {} });
    playingRef.current = [];
    nodesRef.current.forEach((n) => { try { n.disconnect(); } catch {} });
    nodesRef.current = [];
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    micCtxRef.current?.close().catch(() => {});
    micCtxRef.current = null;
    outCtxRef.current?.close().catch(() => {});
    outCtxRef.current = null;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (stateRef.current !== "off") return true;
    setError(null);
    setCaptions({ you: "", sage: "" });
    setTurns([]);
    turnsRef.current = [];
    linkRef.current = { model: 0, handle: null, quick: 0 };
    whyRef.current = "";
    youBufRef.current = "";
    sageBufRef.current = "";
    setMicMuted(false);
    deafUntilRef.current = 0;
    setBoth("connecting");
    const run = ++runRef.current, gone = () => run !== runRef.current;

    try {
      // 1. Mic first — inside the tap gesture, so permission and audio unlock.
      const listen = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const stream = await listen();
      if (gone()) { stream.getTracks().forEach((t) => t.stop()); return true; }
      streamRef.current = stream;

      const { GoogleGenAI, Modality } = await import("@google/genai");
      let models = 1;

      const outCtx = new AudioContext();
      outCtxRef.current = outCtx;
      outCtx.resume().catch(() => {}); // iOS suspends fresh contexts
      nextStartRef.current = 0;

      const markSpeaking = () => {
        if (stateRef.current === "off") return;
        setBoth("speaking");
        if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
        const remaining = Math.max(0, nextStartRef.current - outCtx.currentTime);
        // Ignore the mic for as long as she is audible, plus the room's tail.
        deafUntilRef.current = Date.now() + remaining * 1000 + TAIL_MS;
        speakTimerRef.current = setTimeout(() => {
          if (stateRef.current === "speaking") setBoth("listening");
        }, remaining * 1000 + TAIL_MS);
      };

      /** 2. Open one line. Null once it is talking, or how it ended if it never did. */
      const dial = async (link: Link): Promise<Ended | null> => {
        const line = ++lineRef.current, mine = () => line === lineRef.current && stateRef.current !== "off";
        linkRef.current = link;
        busyRef.current = 0;
        moveRef.current = null;

        const res = await fetch("/api/voice/live-token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ why: whyRef.current }), signal: AbortSignal.timeout(15_000) }).catch(() => null);
        const json = await res?.json().catch(() => null);
        if (json && !json.ok && res!.status < 502 && !turnsRef.current.length) throw new Error(json.error ?? "token failed");
        if (!json?.ok) { whyRef.current = "no token"; return { ready: false, aged: 0, net: true }; }
        const { token, models: names } = json.data as { token: string; models: string[] };
        models = names.length;
        const model = names[Math.min(link.model, names.length - 1)];
        const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1alpha" } });
        // A line that could not be picked up where it was is told what was said.
        const before = link.handle ? "" : turnsRef.current.slice(-12).map((t) => `${t.role === "you" ? "Him" : "You"}: ${t.text}`).join("\n");

        let upAt = 0, over: (e: Ended) => void = () => {};
        const failed = new Promise<Ended>((resolve) => { over = resolve; });
        const ended = (why: string, net?: boolean, asked?: boolean) => {
          if (!mine()) return;
          whyRef.current = `${model}, ${upAt ? `up ${Math.round((Date.now() - upAt) / 1000)}s` : "never opened"}: ${why}`;
          console.warn(`[live] ${whyRef.current}`);
          const how: Ended = { ready: !!upAt, aged: asked ? STEADY_MS : upAt ? Date.now() - upAt : 0, ...(net ? { net } : {}) };
          if (!upAt) { over(how); return; }
          lineRef.current += 1;
          sessionRef.current = null;
          flush();
          void hold(nextLink(linkRef.current, how, models)).then((ok) => {
            if (ok || gone()) return;
            stop();
            lostRef.current?.();
          });
        };

        const connecting = ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } },
          systemInstruction:
            SYSTEM_BASE +
            moodClause(useShellStore.getState().mood) +
            ` Current datetime: ${new Date().toISOString()} (user timezone: ${TZ}). Use your tools whenever they apply, then confirm the outcome briefly.` +
            (before ? `\nThe line dropped for a moment. Carry on without mentioning it. So far:\n${before}` : ""),
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          // Without these a conversation is cut off when its memory is full or
          // its connection reaches its age limit.
          contextWindowCompression: { slidingWindow: {} },
          sessionResumption: link.handle ? { handle: link.handle } : {},
          // Plain-JSON declarations; the SDK's Type enum values are these strings.
          // The newer models answer before a tool is done unless told to wait.
          tools: (model.startsWith("gemini-2.5") ? LIVE_TOOLS : LIVE_TOOLS.map((t) => ({ functionDeclarations: t.functionDeclarations.map((f) => ({ ...f, behavior: "BLOCKING" })) }))) as never,
        },
        callbacks: {
          onmessage: (m: {
            sessionResumptionUpdate?: { newHandle?: string; resumable?: boolean };
            goAway?: { timeLeft?: string };
            toolCall?: { functionCalls?: { id?: string; name?: string; args?: Record<string, unknown> }[] };
            serverContent?: {
              interrupted?: boolean;
              inputTranscription?: { text?: string };
              outputTranscription?: { text?: string };
              turnComplete?: boolean;
              modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
            };
          }) => {
            if (!mine()) return;
            if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) linkRef.current = { ...linkRef.current, handle: m.sessionResumptionUpdate.newHandle };
            if (m.goAway) {
              // Asked to leave. Between turns nobody hears it; the close itself is the backstop.
              const session = sessionRef.current;
              moveRef.current = () => { moveRef.current = null; ended("asked to move", false, true); try { session?.close(); } catch {} };
              if (stateRef.current === "listening" && !youBufRef.current && !busyRef.current) moveRef.current();
              return;
            }
            // Function calls from the model → run server-side, stream result back.
            if (m.toolCall?.functionCalls?.length) {
              busyRef.current += 1;
              (async () => {
                const responses = await Promise.all(
                  m.toolCall!.functionCalls!.map(async (fc) => {
                    // Two tools are answered in the browser, because their
                    // answer only exists there: which page to open, and what
                    // is currently rendered on the screen.
                    if (fc.name === "read_screen") {
                      const ctx = capturePage();
                      return {
                        id: fc.id,
                        name: "read_screen",
                        response: ctx && ctx.panes.length
                          ? { ok: true, result: `He is on the ${ctx.name} screen. It shows:\n${ctx.panes.map((t) => `- ${t}`).join("\n")}` }
                          : { ok: true, result: "The screen has nothing readable on it right now." },
                      };
                    }
                    // `navigate` is handled client-side — show the page and go.
                    if (fc.name === "navigate") {
                      const page = String((fc.args as { page?: string })?.page ?? "");
                      window.dispatchEvent(new CustomEvent("sage:navigate", { detail: page }));
                      return { id: fc.id, name: "navigate", response: { ok: true, result: `Opening ${page}.` } };
                    }
                    if (fc.name === "show_picture") {
                      const of = String((fc.args as { of?: string })?.of ?? "").slice(0, 160);
                      window.dispatchEvent(new CustomEvent("sage:picture", { detail: of }));
                      return { id: fc.id, name: "show_picture", response: of ? { ok: true, result: "It is being drawn on the Home screen. It takes a few seconds." } : { ok: false, error: "Of what?" } };
                    }
                    if (fc.name === "play_sound") {
                      const { what = "", minutes } = (fc.args ?? {}) as { what?: string; minutes?: number }, s = useSound.getState(), a = readSound(`play ${what}`);
                      if (/^(?:stop|off|quiet)/i.test(what)) s.stop(); else if (a?.do === "play") await s.play(a.mix);
                      if (minutes) s.sleepIn(Math.min(600, Math.max(1, Math.round(minutes))));
                      const known = !what || a || /^(?:stop|off|quiet)/i.test(what);
                      return { id: fc.id, name: "play_sound", response: known ? { ok: true, result: "Done." } : { ok: false, error: "Nothing here sounds like that. There is noise, rain, thunder, sea, wind, stream, fire, crickets, fan, train, vinyl and chords." } };
                    }
                    const r = await fetch("/api/voice/tool", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ name: fc.name, args: fc.args ?? {} }),
                      signal: AbortSignal.timeout(25_000),
                    })
                      .then((x) => x.json())
                      .catch(() => ({ ok: false, error: "network" }));
                    // Broadcast to the UI so panels light up + refresh live.
                    const res = r as { ok?: boolean; result?: unknown; error?: string };
                    window.dispatchEvent(
                      new CustomEvent("sage:action", {
                        detail: {
                          name: fc.name ?? "",
                          ok: res?.ok !== false,
                          result: typeof res?.result === "string" ? res.result : res?.error,
                        },
                      }),
                    );
                    return { id: fc.id, name: fc.name ?? "", response: r as Record<string, unknown> };
                  }),
                );
                if (!mine()) return;
                try {
                  sessionRef.current?.sendToolResponse({ functionResponses: responses });
                } catch {}
              })().catch(() => {}).finally(() => { if (mine()) busyRef.current = Math.max(0, busyRef.current - 1); });
              return;
            }
            const sc = m.serverContent;
            if (!sc) return;
            if (sc.interrupted) {
              // Barge-in: cut playback instantly.
              playingRef.current.forEach((s) => { try { s.stop(); } catch {} });
              playingRef.current = [];
              nextStartRef.current = outCtx.currentTime;
              // Without this the pending speaking→listening timer fires later
              // and flips state again, on a turn that has already ended.
              if (speakTimerRef.current) { clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
              deafUntilRef.current = 0;
              abandonTurnRef.current = false;
              setBoth("listening");
              return;
            }
            if (sc.inputTranscription?.text) {
              youBufRef.current = (youBufRef.current + sc.inputTranscription.text).slice(-600);
              setCaptions((c) => ({ ...c, you: youBufRef.current.slice(-160) }));
            }
            if (sc.outputTranscription?.text) {
              sageBufRef.current = (sageBufRef.current + sc.outputTranscription.text).slice(-1200);
              setCaptions((c) => ({ ...c, sage: sageBufRef.current.slice(-220) }));
            }
            if (sc.turnComplete) {
              abandonTurnRef.current = false;
              flush();
              if (moveRef.current && !busyRef.current) { moveRef.current(); return; }
            }
            for (const part of sc.modelTurn?.parts ?? []) {
              // You told her to stop; the rest of this turn is not wanted.
              if (abandonTurnRef.current) break;
              const data = part.inlineData?.data;
              if (!data) continue;
              const pcm = base64ToPcm(data);
              const buf = outCtx.createBuffer(1, pcm.length, 24000);
              buf.copyToChannel(pcm, 0);
              const src = outCtx.createBufferSource();
              src.buffer = buf;
              src.connect(outCtx.destination);
              const at = Math.max(outCtx.currentTime + 0.04, nextStartRef.current);
              src.start(at);
              nextStartRef.current = at + buf.duration;
              playingRef.current.push(src);
              src.onended = () => {
                playingRef.current = playingRef.current.filter((x) => x !== src);
              };
              markSpeaking();
            }
          },
          // The close that follows says more than the error does.
          onerror: () => {},
          onclose: (e?: { code?: number; reason?: string }) => ended(`closed ${e?.code ?? "?"} ${e?.reason ?? ""}`.trim(), e?.code === 1006 || !navigator.onLine),
        },
        });
        const late = setTimeout(() => ended("no answer in 10s"), 10_000);
        const session = await Promise.race([connecting, failed]);
        clearTimeout(late);
        // One that opens after it was given up on is put down again.
        if (!mine() || "ready" in session) {
          void connecting.then((x) => { try { x.close(); } catch {} }, () => {});
          return "ready" in session ? session : { ready: false, aged: 0 };
        }
        upAt = Date.now();
        sessionRef.current = session as unknown as LiveSessionLike;
        setBoth("listening");
        return null;
      };

      /** Keep dialling until a line holds. False when there is nothing left to try. */
      const hold = async (link: (Link & { wait?: number }) | null): Promise<boolean> => {
        for (let next = link; next && !gone(); ) {
          setBoth("connecting");
          if (next.wait) await new Promise((r) => setTimeout(r, next!.wait));
          if (gone()) return true;
          const how = await dial(next).catch((e: unknown) => { if (turnsRef.current.length) return { ready: false, aged: 0 } as Ended; throw e; });
          if (!how) return true;
          if (gone()) return true;
          next = nextLink(linkRef.current, how, models);
        }
        return gone();
      };
      if (!(await hold(linkRef.current))) throw new Error("no live model would open");
      if (gone()) return true;

      // 3. Stream the mic: capture at native rate, downsample to 16 kHz PCM.
      const micCtx = new AudioContext();
      micCtxRef.current = micCtx;
      micCtx.resume().catch(() => {});
      const proc = micCtx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        if (!sessionRef.current || stateRef.current === "off" || busyRef.current) return;
        // Do not feed her own voice back to the server.
        if (Date.now() < deafUntilRef.current) return;
        const data = toPcm16Base64(e.inputBuffer.getChannelData(0), micCtx.sampleRate);
        try {
          sessionRef.current.sendRealtimeInput({ audio: { data, mimeType: "audio/pcm;rate=16000" } });
        } catch {}
      };
      // A ScriptProcessor only runs while connected to something. Routing it
      // through a muted gain node keeps it alive without any path from the
      // microphone to the speakers — a wiring mistake there is a feedback
      // squeal, and the safe version costs one node.
      const sink = micCtx.createGain();
      sink.gain.value = 0;
      proc.connect(sink);
      sink.connect(micCtx.destination);
      const hear = (from: MediaStream) => {
        const src = micCtx.createMediaStreamSource(from);
        src.connect(proc);
        nodesRef.current = [src, proc, sink];
        // A call, another app or a pair of earbuds can take the microphone away.
        from.getAudioTracks()[0]?.addEventListener("ended", async () => {
          if (gone() || streamRef.current !== from) return;
          const again = await listen().catch(() => null);
          if (!again) { setError("The microphone was taken away. Close this and start again."); return; }
          if (gone()) { again.getTracks().forEach((t) => t.stop()); return; }
          src.disconnect();
          streamRef.current = again;
          setMicMuted(false);
          hear(again);
        });
      };
      hear(stream);
      // Phones suspend sound when the screen goes off and do not start it again.
      wakeRef.current = () => { if (document.visibilityState === "visible") { micCtx.resume().catch(() => {}); outCtx.resume().catch(() => {}); } };
      document.addEventListener("visibilitychange", wakeRef.current);

      return true;
    } catch (err) {
      if (gone()) return true;
      const msg = err instanceof Error ? err.message : "connection failed";
      setError(
        /not-?allowed|denied/i.test(msg)
          ? "MICROPHONE BLOCKED — allow mic access for this site"
          : `LIVE MODE UNAVAILABLE — ${msg.slice(0, 80)}`,
      );
      stop();
      return false;
    }
  }, [stop, flush]);

  /**
   * Cut her off.
   *
   * The microphone is deliberately deaf while she speaks, so talking over her
   * cannot interrupt her any more — this is what replaces that. It stops what
   * is playing, discards the rest of the turn, and starts listening
   * immediately rather than waiting out the tail.
   */
  const interrupt = useCallback(() => {
    if (stateRef.current !== "speaking") return;
    abandonTurnRef.current = true;
    playingRef.current.forEach((s) => { try { s.stop(); } catch {} });
    playingRef.current = [];
    if (outCtxRef.current) nextStartRef.current = outCtxRef.current.currentTime;
    if (speakTimerRef.current) { clearTimeout(speakTimerRef.current); speakTimerRef.current = null; }
    deafUntilRef.current = 0;
    setBoth("listening");
  }, []);

  /**
   * Mute the microphone without dropping the session.
   *
   * Disabling the track rather than stopping it matters: stopping releases the
   * device, which drops the browser's recording indicator but also means
   * unmuting has to re-request permission and rebuild the audio graph. A
   * disabled track keeps the pipeline intact and simply emits silence, so
   * unmuting is instant and the conversation survives.
   */
  const setMicEnabled = useCallback((on: boolean) => {
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = on; });
    setMicMuted(!on);
  }, []);

  const toggleMic = useCallback(() => {
    const track = streamRef.current?.getAudioTracks()[0];
    // Read the live track rather than React state — a track can be disabled by
    // the OS or another tab, and state would then be lying. With no track at
    // all there is nothing to toggle, and flipping the flag anyway just made
    // the button lie in the opposite direction.
    if (!track) return;
    setMicEnabled(!track.enabled);
  }, [setMicEnabled]);

  return { state, error, captions, turns, start, stop, interrupt, micMuted, toggleMic, setMicEnabled };
}
