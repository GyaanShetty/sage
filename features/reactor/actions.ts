import {
  Activity, AlarmClock, CalendarRange, CheckSquare, Crosshair, Feather, Flame, Hand, IdCard, Keyboard, Layers, LogOut, Mic, Moon, MoonStar, NotebookPen, Palette, Radar, Receipt,
  Sparkles, Split, Sunrise, Volume2, type LucideIcon,
} from "lucide-react";
import { nextSuit, SUITS } from "@/lib/suit";
import { readLook, setLook } from "@/lib/look";
import { sound } from "@/lib/sound";
import { useShellStore } from "@/features/shell/store";

/** The verbs. Choosing one types it, so the next time he can type it himself. */
export const VERBS: { word: string; label: string; example: string; icon: LucideIcon }[] = [
  { word: "task ", label: "Task", example: "task call mum friday 6pm", icon: CheckSquare },
  { word: "remind me ", label: "Remind", example: "remind me in 20 min to stretch", icon: AlarmClock },
  { word: "note ", label: "Note", example: "note the thing you just thought of", icon: NotebookPen },
  { word: "spent ", label: "Spent", example: "spent 250 on coffee", icon: Receipt },
  { word: "done ", label: "Done", example: "done gym", icon: Flame },
  { word: "ask ", label: "Ask", example: "ask what the plan is for monday", icon: Sparkles },
  { word: "about ", label: "About", example: "about priya, or a company, or an exam", icon: IdCard },
  { word: "what if ", label: "What if", example: "what if I take the internship in june", icon: Split },
  { word: "journal ", label: "Journal", example: "journal slept badly, good session though", icon: Feather },
];

/** Questions with nothing to add, offered before anything is typed. */
export const READS: { line: string; label: string; hint: string; words: string; icon: LucideIcon }[] = [
  { line: "what next", label: "What to do next", hint: "one thing", words: "next now plan start task", icon: Crosshair },
  { line: "what's off", label: "What is unusual", hint: "against your normal", words: "anomaly odd off different trend", icon: Activity },
  { line: "my week", label: "How the week went", hint: "life report", words: "report week weekly summary", icon: CalendarRange },
  { line: "last night", label: "What it did overnight", hint: "night shift", words: "night overnight shift", icon: MoonStar },
];

export interface Act {
  id: string; label: string; hint: string; words: string; icon: LucideIcon;
  /** Stays open after, because the change is one you want to see. */
  stay?: boolean;
  run: () => void | string;
}

const fire = (name: string) => () => { window.dispatchEvent(new CustomEvent(name)); };

export const ACTS: Act[] = [
  { id: "voice", label: "Talk to SAGE", hint: "live voice", words: "voice mic speak call", icon: Mic, run: fire("sage:engage-voice") },
  { id: "brief", label: "Play the morning brief", hint: "read aloud", words: "debrief briefing daily today", icon: Sunrise, run: fire("sage:replay-brief") },
  { id: "standby", label: "Standby screen", hint: "clock and quiet", words: "ambient idle sleep screensaver", icon: Moon, run: fire("sage:ambient-now") },
  {
    id: "wake", label: "Wake word", hint: "“Hey Sage”", words: "listen always on", icon: Radar, stay: true,
    run: () => { const s = useShellStore.getState(); s.setWakeWord(!s.wakeWord); return s.wakeWord ? "Wake word off" : "Listening for “Hey Sage”"; },
  },
  {
    id: "gesture", label: "Hand control", hint: "turn the ring by camera", words: "gesture camera hands free wave", icon: Hand, stay: true,
    run: () => { const s = useShellStore.getState(); s.setGestureNav(!s.gestureNav); return s.gestureNav ? "Hand control off" : "Hand control on"; },
  },
  {
    id: "suit", label: "Change the light", hint: SUITS.map((s) => s.name.toLowerCase()).join(" · "), words: "suit colour color accent theme ice gold mint", icon: Palette, stay: true,
    run: () => { const to = nextSuit(); return SUITS.find((s) => s.id === to)!.name; },
  },
  {
    id: "sound", label: "Sound", hint: "on or off", words: "mute volume silent quiet", icon: Volume2, stay: true,
    run: () => (sound.toggle() ? "Sound on" : "Sound off"),
  },
  { id: "look", label: "Switch look", hint: "terminal or field", words: "theme design ui layout", icon: Layers, run: () => setLook(readLook(document.cookie) === "field" ? "terminal" : "field") },
  { id: "keys", label: "Keyboard shortcuts", hint: "?", words: "keys jump help", icon: Keyboard, run: fire("sage:keys") },
  {
    id: "logout", label: "Log out", hint: "end this session", words: "sign out lock exit leave", icon: LogOut,
    // A full reload: the cookie is gone and every page held behind it must go too.
    run: () => { void fetch("/api/auth/logout", { method: "POST" }).finally(() => { window.location.href = "/login"; }); },
  },
];
