"use client";

import { mathsAloud } from "@/core/maths";
import { useCallback, useEffect, useRef, useState } from "react";
import { speakLowLatency, forgetRest } from "@/lib/speak";

export type AssistantState = "off" | "sleeping" | "listening" | "thinking" | "speaking";

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

function createRecognition(): RecognitionLike | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => RecognitionLike;
    webkitSpeechRecognition?: new () => RecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

const WAKE_RE = /\b(hey\s+)?sage\b.*\b(wake|up|hello|hi)\b|\bwake\s+up\b.*\bsage\b|\bhey\s+sage\b/i;
const SLEEP_RE = /\b(go\s+to\s+sleep|goodbye|good\s*night|stand\s+down|that('?s| is)\s+all)\b/i;

/** Fallback browser voice: prefer a deep British male English voice. */
function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  return (
    voices.find((v) => /en-GB/i.test(v.lang) && /male|daniel|george|arthur|oliver/i.test(v.name)) ??
    voices.find((v) => v.name === "Google UK English Male") ??
    voices.find((v) => /en-GB/i.test(v.lang)) ??
    voices.find((v) => /^en/i.test(v.lang) && /male|daniel|alex|fred|aaron/i.test(v.name)) ??
    voices.find((v) => /^en/i.test(v.lang)) ??
    null
  );
}

/** How long it stays with you in silence before it goes back to sleep. */
const PATIENCE_MS = 120_000;

/**
 * JARVIS-style voice assistant loop:
 * off → (enable) → sleeping: passive wake-word listening ("Sage, wake up")
 * → listening: capture an utterance → thinking: ask SAGE → speaking: reply aloud
 * → listening again (continuous conversation) … until sleep phrase or silence.
 */
export function useVoiceAssistant({ onUtterance }: { onUtterance: (text: string) => Promise<string> }) {
  const [state, setState] = useState<AssistantState>("off");
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastHeard, setLastHeard] = useState("");
  const [lastReply, setLastReply] = useState("");
  const stateRef = useRef<AssistantState>("off");
  const recognitionRef = useRef<RecognitionLike | null>(null);
  /** The last listen ended on something that trying again will not fix. */
  const deadRef = useRef(false);

  const setBoth = (s: AssistantState) => {
    stateRef.current = s;
    setState(s);
  };

  useEffect(() => {
    setSupported(!!createRecognition() && "speechSynthesis" in window);
    window.speechSynthesis?.getVoices(); // warm the voice list
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  /**
   * Mobile browsers only allow audio started by a user gesture. Call this
   * inside the tap: it primes one persistent <audio> element (and the speech
   * synth) that speak() then reuses, so replies are allowed to play later.
   */
  const unlockAudio = useCallback(() => {
    try {
      const a = audioRef.current ?? new Audio();
      // 1-sample silent WAV — playing it inside the gesture unlocks the element.
      a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
      a.play().catch(() => {});
      audioRef.current = a;
      const synth = window.speechSynthesis;
      if (synth) {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      }
    } catch {}
  }, []);

  const speak = useCallback(async (text: string) => {
    // Not truncated. This used to cut at 1400 characters, so a long answer was
    // silently abridged before it was ever spoken — the length is handled by
    // splitting into parts downstream, not by throwing the tail away.
    const clean = mathsAloud(text)
      .replace(/```[\s\S]*?```/g, " I've put the code on screen. ")
      .replace(/[*_#`>\[\]()|]/g, "")
      .trim();

    // Neural TTS, streamed: playback starts on the first chunk instead of
    // after the whole file arrives. The gesture-unlocked element is handed in
    // so mobile autoplay policy still lets it sound.
    try {
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;

      let settle: (() => void) | null = null;
      const finished = new Promise<void>((resolve) => { settle = resolve; });
      const done = () => { settle?.(); settle = null; };

      // Never wait longer than the speech could plausibly take. Without this a
      // stream that stalls, or a play() the browser quietly refuses, would
      // hang the turn forever and the loop would never listen again.
      const words = clean.split(/\s+/).length;
      // Generous, and no longer capped at ninety seconds: a long answer now
      // plays its parts back to back instead of stopping after the first, so
      // the old ceiling fired mid-answer and set the loop listening while SAGE
      // was still talking. Doubled over the estimate, because the guard exists
      // for a stall, not for a slow reader.
      const ceiling = Math.min(900_000, 8_000 + (words / 2.3) * 2000);
      const guard = window.setTimeout(done, ceiling);

      // A null element means browser speech took over — it still calls
      // onended, so we wait either way rather than talking over ourselves.
      const el = await speakLowLatency(clean, { fast: true, audio, onended: done });
      if (el) el.onerror = done;

      await finished;
      window.clearTimeout(guard);
      return;
    } catch {
      /* fall through to browser synthesis */
    }

    await new Promise<void>((resolve) => {
      const synth = window.speechSynthesis;
      if (!synth) return resolve();
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = 0.94;
      utterance.pitch = 0.78; // deeper
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      synth.speak(utterance);
    });
  }, []);

  /** One recognition session; resolves with the final transcript ("" on nothing).
   *  The time limit is on silence: every word heard starts it again. */
  const listenOnce = useCallback((timeoutMs: number) => {
    return new Promise<string>((resolve) => {
      const recognition = createRecognition();
      if (!recognition) { deadRef.current = true; setError("This browser cannot listen. Type instead, or use Chrome or Safari."); return resolve(""); }
      recognitionRef.current = recognition;
      let transcript = "";
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(transcript.trim());
      };
      let timer: ReturnType<typeof setTimeout>;
      const wait = () => { clearTimeout(timer); timer = setTimeout(() => { try { recognition.stop(); } catch {} }, timeoutMs); };
      wait();
      recognition.lang = navigator.language || "en-US";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let text = "";
        for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript;
        transcript = text;
        if (!done) wait();
      };
      recognition.onend = finish;
      recognition.onerror = (event) => {
        deadRef.current = event.error !== "no-speech" && event.error !== "aborted";
        if (event.error === "not-allowed") {
          setError("MICROPHONE BLOCKED — allow mic access for this site in your browser");
        } else if (event.error === "service-not-allowed") {
          setError("SPEECH SERVICE DISABLED — on iPhone enable Settings → Siri → Dictation, then reload");
        } else if (event.error === "network") {
          setError("SPEECH SERVICE UNREACHABLE — try Chrome, or check connection");
        } else if (event.error === "audio-capture") {
          setError("NO MICROPHONE FOUND — check your device's mic");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setError(`VOICE ERROR — ${event.error}`);
        }
        finish();
      };
      try {
        recognition.start();
      } catch {
        finish();
      }
    });
  }, []);

  const conversationLoop = useCallback(async () => {
    // Browsers end a silent listen after a few seconds. Two of those used to
    // send it to sleep, so a pause to think ended the conversation.
    let heardAt = Date.now();
    while (stateRef.current !== "off") {
      setBoth("listening");
      deadRef.current = false;
      const began = Date.now(), heard = await listenOnce(10_000);
      if ((stateRef.current as AssistantState) === "off") return;

      if (!heard) {
        if (deadRef.current || Date.now() - heardAt > PATIENCE_MS) break; // back to sleep
        // A listen that ends at once would otherwise spin.
        if (Date.now() - began < 800) await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      setLastHeard(heard);

      if (SLEEP_RE.test(heard)) {
        setBoth("speaking");
        await speak("Very good. I'll be here when you need me.");
        break;
      }

      setBoth("thinking");
      let reply: string;
      try {
        reply = await onUtterance(heard);
      } catch {
        reply = "I hit a snag processing that. Shall we try again?";
      }
      if ((stateRef.current as AssistantState) === "off") return;
      setLastReply(reply);
      setBoth("speaking");
      await speak(reply || "Done.");
      heardAt = Date.now();
    }
    if (stateRef.current !== "off") wakeLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenOnce, speak, onUtterance]);

  const wakeLoop = useCallback(async () => {
    setBoth("sleeping");
    while (stateRef.current === "sleeping") {
      // Nothing to listen with. The panel stays, for typing and for the reason.
      if (deadRef.current) return;
      const began = Date.now(), heard = await listenOnce(15_000);
      if (!heard && Date.now() - began < 800) await new Promise((r) => setTimeout(r, 800));
      if (stateRef.current !== "sleeping") return;
      if (heard && WAKE_RE.test(heard)) {
        setBoth("speaking");
        await speak("At your service.");
        await conversationLoop();
        return;
      }
    }
  }, [listenOnce, speak, conversationLoop]);

  const enable = useCallback(() => {
    if (stateRef.current !== "off") return;
    deadRef.current = false;
    unlockAudio();
    wakeLoop();
  }, [wakeLoop, unlockAudio]);

  /** Skip the wake word: jump straight into conversation. */
  const engage = useCallback(async () => {
    if (stateRef.current !== "off") return;
    setError(null);
    unlockAudio();
    // Force the mic permission prompt up front so failures are visible.
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("MIC UNAVAILABLE HERE — open SAGE in the Safari/Chrome browser to use voice");
        setBoth("listening");
        setTimeout(() => { if (stateRef.current === "listening") setBoth("off"); }, 8000);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setError(
        name === "NotFoundError"
          ? "NO MICROPHONE FOUND — check your device's mic"
          : name === "NotAllowedError"
            ? "MICROPHONE BLOCKED — allow mic access for this site (Settings → Safari/Chrome → Microphone)"
            : `MIC ERROR — ${name || "unknown"}. Allow mic access and reload.`,
      );
      setBoth("listening"); // open the overlay so the error is visible
      setTimeout(() => { if (stateRef.current === "listening") setBoth("off"); }, 8000);
      return;
    }
    // ChatGPT-style: no spoken preamble — start listening instantly for a
    // tight one-to-one exchange. A short chime cue instead of a TTS round-trip.
    // The loop runs while the state is not off, so it has to be on first.
    setBoth("listening");
    conversationLoop();
  }, [conversationLoop, unlockAudio]);

  const disable = useCallback(() => {
    setBoth("off");
    try {
      recognitionRef.current?.abort();
    } catch {}
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    // Pausing the element stops the part that is playing; this stops the ones
    // queued behind it, which would otherwise start talking on their own.
    forgetRest();
  }, []);

  useEffect(() => () => disable(), [disable]);

  return { state, supported, error, lastHeard, lastReply, enable, engage, disable };
}
