"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AArrowUp, Bell, Contrast, Hand, Pointer, Underline, Waves, LayoutDashboard, Mic, Moon, Palette, Radio, Rows3, Smile, Volume2 } from "lucide-react";
import { Box } from "@/components/page";
import { SoundDial } from "@/components/sound-dial";
import { useLook } from "@/components/look";
import { setLook } from "@/lib/look";
import { SUITS, SUIT_EVENT, readSuit, wearSuit, type Suit } from "@/lib/suit";
import { useShellStore } from "@/features/shell/store";
import { APP_NAME } from "@/lib/config";
import { useDensity } from "@/lib/density-pref";
import { disablePush, enablePush, pushEnabled, pushSupported } from "@/features/notifications/push-client";
import { SIZES } from "@/lib/ease";
import { setEase, useEase } from "@/lib/use-ease";
import { Row, Toggle } from "./row";

const onSuit = (cb: () => void) => { window.addEventListener(SUIT_EVENT, cb); return () => window.removeEventListener(SUIT_EVENT, cb); };
const MOODS = { formal: "Formal", balanced: "Balanced", playful: "Playful" } as const;

/** Kept on this device, so a phone and a desk can differ. */
export function Preferences() {
  const s = useShellStore();
  const look = useLook();
  const suit = useSyncExternalStore<Suit>(onSuit, readSuit, () => "ice");
  const ease = useEase();
  const { value: density, set: setDensity } = useDensity();

  const [notify, setNotify] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  // What the browser remembers is not known until it is asked, so the switches
  // wait for that rather than showing one answer and flipping to another.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    pushEnabled().then(setNotify).catch(() => {});
  }, []);

  const toggleNotify = async () => {
    if (notifyBusy) return;
    setNotifyBusy(true);
    setNotifyMsg(null);
    try {
      if (notify) {
        await disablePush();
        setNotify(false);
      } else {
        const r = await enablePush();
        setNotify(r.ok);
        if (!r.ok) setNotifyMsg(r.reason ?? "Couldn't turn them on.");
      }
    } finally {
      setNotifyBusy(false);
    }
  };

  if (!mounted) return <Box title="Look"><p className="set-off" style={{ minHeight: 420 }}>Asking this browser</p></Box>;

  return (
    <>
      <Box title="Easier to use">
        <Row icon={AArrowUp} name="Text size" note="Everything grows together, and the page lays itself out again to fit.">
          <div className="pick" role="group" aria-label="Text size">{SIZES.map((x) => <button key={x.id} type="button" aria-pressed={ease.size === x.id} onClick={() => setEase({ size: x.id })}>{x.name}</button>)}</div>
        </Row>
        <Row short icon={Contrast} name="More contrast" note="Brighter words, stronger lines, quieter pictures."><Toggle name="More contrast" on={ease.contrast} onClick={() => setEase({ contrast: !ease.contrast })} /></Row>
        <Row short icon={Pointer} name="Bigger buttons" note="Everything you press is at least a fingertip tall."><Toggle name="Bigger buttons" on={ease.big} onClick={() => setEase({ big: !ease.big })} /></Row>
        <Row short icon={Waves} name="Less movement" note="Things appear instead of sliding. Follows your device if that already asks for it."><Toggle name="Less movement" on={ease.calm} onClick={() => setEase({ calm: !ease.calm })} /></Row>
        <Row short icon={Underline} name="Underline links" note="So they don't rely on colour."><Toggle name="Underline links" on={ease.lines} onClick={() => setEase({ lines: !ease.lines })} /></Row>
      </Box>

      <Box title="Look">
        <Row icon={Palette} name="Light" note="The one colour for whatever is live, chosen or listening.">
          <div className="set-suits" role="radiogroup" aria-label="Light">
            {SUITS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={suit === x.id} style={{ "--c": x.arc } as React.CSSProperties} onClick={() => wearSuit(x.id)}>{x.name}</button>
            ))}
          </div>
        </Row>
        <Row icon={LayoutDashboard} name="Layout" note="Terminal is dense panes. Field is roomier, with pictures.">
          <div className="pick">
            {(["terminal", "field"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={look === v} onClick={() => { if (look !== v) setLook(v); }}>{v === "field" ? "Field" : "Terminal"}</button>
            ))}
          </div>
        </Row>
        <Row short icon={Rows3} name="Compact" note="Tighter spacing, for a half-width window.">
          <Toggle name="Compact" on={density === "compact"} onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")} />
        </Row>
        <Row short icon={Moon} name="Standby screen" note="A clock and the day ahead after 90 seconds of quiet.">
          <Toggle name="Standby screen" on={s.ambientArmed} onClick={() => s.setAmbientArmed(!s.ambientArmed)} />
        </Row>
      </Box>

      <Box title="Voice and hands">
        <Row short icon={Radio} name="Wake word" note={`Say "${APP_NAME}" to start talking. The microphone stays on while this tab is open.`}>
          <Toggle name="Wake word" on={s.wakeWord} onClick={() => s.setWakeWord(!s.wakeWord)} />
        </Row>
        <Row icon={Mic} name="Voice" note={s.voiceMode === "device" ? "Your device's own voice. Instant, and works offline." : "The full voice, with a free one behind it."}>
          <div className="pick">
            {([["cloud", "Full"], ["device", "On device"]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={s.voiceMode === v} onClick={() => s.setVoiceMode(v)}>{label}</button>
            ))}
          </div>
        </Row>
        <Row icon={Smile} name="Manner" note="How much personality comes through." wide={
          <>
            <input type="range" min={0} max={100} value={s.moodValue} onChange={(e) => s.setMoodValue(Number(e.target.value))} className="mood-range w-full" aria-label="Manner, from formal to playful" />
            <div className="set-mood"><span>Formal</span><span>Playful</span></div>
          </>
        }>
          <span className="set-ok">{MOODS[s.mood as keyof typeof MOODS] ?? "Balanced"}</span>
        </Row>
        <Row short icon={Hand} name="Hand control" note="Move your hand to move the cursor, pinch to press, pinch and drag to scroll. The picture stays in your browser.">
          <Toggle name="Hand control" on={s.gestureNav} onClick={() => s.setGestureNav(!s.gestureNav)} />
        </Row>
        <Row icon={Volume2} name="Interface sound" note="Starts after your first click, because browsers insist." wide={<SoundDial />} />
        {pushSupported() && (
          <Row short icon={Bell} name="Notifications" note={notifyMsg ?? "Reminders, late tasks and alerts, even with the app closed."}>
            <Toggle name="Notifications" on={notify} busy={notifyBusy} onClick={toggleNotify} />
          </Row>
        )}
      </Box>
    </>
  );
}
