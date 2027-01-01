"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check, ExternalLink, Loader2, RotateCcw, Plus, FileText, CandlestickChart, Volume2, Square, Play, Pause, Zap, SlidersHorizontal, Code2,
} from "lucide-react";
import Link from "next/link";
import { Scenery } from "@/components/kit";
import { readJson } from "@/lib/share";
import "@/components/page.css";
import { Standby } from "@/components/standby";
import type { Life } from "@/core/life";
import { leftOf, stepOf, type Put, type StepId } from "@/core/morning";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { cn } from "@/lib/utils";
import { sound } from "@/lib/sound";
import { speakLowLatency, forgetRest } from "@/lib/speak";
import { ResearchPanel } from "./research-panel";
import { Arrange, BodyStep, Papers, PlanStep, Top, useTop, WriteStep, type Health } from "./steps";
import { useMorning } from "./use-morning";
import "@/features/dashboard/command.css";
import "./morning.css";
import { TZ } from "@/lib/config";

interface Synthesis { summary: string; connections: string[]; watch: string[]; actions: string[]; spoken?: string }
interface Video { id: string; title: string; channel: string; thumb: string }

interface Email { from: string; subject: string; snippet: string; id?: string; important?: boolean }
interface Daily { link: string; title: string; difficulty: string }
interface Stats { streak: number; solved: { all: number }; todaySolved: number; calendar?: Record<string, number> }

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** What is waiting in the day, for the line under the clock. */
const first = (life: Life | null, hm: string) => life?.slots.find((s) => s.at !== "any time" && s.at > hm && !s.done);

/**
 * The morning, one step at a time.
 *
 * The steps, their order and their minutes are his. Each one runs on a clock
 * that says when the whole thing will be over, and what is written and chosen
 * here goes into the day's own note when it is.
 */
export function MorningBlock() {
  const m = useMorning(), { run, setup } = m;
  const [active, setActive] = useState<StepId | null>(null), [arranging, setArranging] = useState(false);
  const life = useFeed<Life>("/api/life", { everyMs: 2 * 60_000 }).data, sky = useFeed<{ temp: number }>("/api/weather", { everyMs: 15 * 60_000 }).data, health = useFeed<Health>("/api/health?days=30", { everyMs: 10 * 60_000, scopes: ["health"] }).data;
  const top = useTop(run, m.change);
  const [emails, setEmails] = useState<Email[] | null | undefined>(undefined);
  const [lc, setLc] = useState<{ daily: Daily | null; stats: Stats | null; hasUser: boolean } | null>(null);
  const [syn, setSyn] = useState<Synthesis | null>(null);
  // Bumped by "Rewrite": asks the API to bypass its half-day cache and take
  // a different angle, rather than replaying the brief you just read.
  const [synNonce, setSynNonce] = useState(0);
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [savedTasks, setSavedTasks] = useState<Set<string>>(new Set());
  // suggestion → automation state: "designing" while the AI builds it, name once deployed
  const [autos, setAutos] = useState<Record<string, { state: "designing" | "done" | "error"; name?: string }>>({});
  const [savedNote, setSavedNote] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // The steps of this morning, and where it has got to.
  const steps = (setup ?? []).filter((p) => p.on), upNext = steps.find((p) => !run.done.includes(p.id))?.id ?? null;
  useEffect(() => { if (setup && (!active || !setup.some((p) => p.on && p.id === active))) setActive(upNext ?? steps[0].id); }, [setup, active]); // eslint-disable-line react-hooks/exhaustive-deps -- where it opens, not where it goes
  const put: Put | undefined = steps.find((p) => p.id === active);

  // load content for the active step
  useEffect(() => {
    let cancel = false;
    setLoading(true);
    (async () => {
      if (active === "mail") {
        const j = await readJson("/api/gmail/unread").catch(() => null);
        if (!cancel) setEmails(j?.data?.emails ?? null);
      } else if (active === "code") {
        const j = await readJson("/api/leetcode").catch(() => null);
        if (!cancel) setLc(j?.data ?? null);
      } else if (active === "watch") {
        const j = await readJson("/api/youtube").catch(() => null);
        if (!cancel) setVideos(j?.data?.videos ?? []);
      } else if (active === "brief") {
        const j = await readJson(`/api/morning/synthesis${synNonce ? "?refresh=1" : ""}`).catch(() => null);
        const data: Synthesis | null = j?.data ?? null;
        // Do NOT auto-play — SAGE only speaks when you press Listen.
        if (!cancel) setSyn(data);
      }
      if (!cancel) setLoading(false);
    })();
    // Deliberately does NOT stop the speech.
    //
    // This cleanup runs on every `active` change, not only on unmount — so
    // stopping playback here meant pressing Listen and then touching anything
    // in the brief (Next, or any step in the rail) killed the audio
    // mid-sentence. Reading along while it talks is the obvious way to use
    // this, which is why it felt random rather than like a button doing it.
    //
    // Speech now ends only when he stops it or the block actually goes away.
    return () => { cancel = true; };
     
  }, [active, synNonce]);


  const next = async () => {
    if (!put) return;
    sound.blip();
    if (active === "plan" || active === "write") await top.make();
    const after = steps.slice(steps.indexOf(put) + 1).find((p) => !run.done.includes(p.id)) ?? steps.find((p) => p.id !== put.id && !run.done.includes(p.id));
    m.finish(put.id, !after);
    if (after) { setActive(after.id); document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" }); } else sound.success();
  };
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.defaultPrevented) { e.preventDefault(); void nextRef.current(); } };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  }, []);
  // The clock runs against the step that is open.
  const { at } = m;
  useEffect(() => { if (active) at(active); }, [active, at]);

  const addTask = async (title: string) => {
    setSavedTasks((s) => new Set(s).add(title));
    const r = await fetch("/api/task", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: title.slice(0, 200) }) }).catch(() => null);
    if (r?.ok) notifyDataChanged("tasks"); else setSavedTasks((s) => { const n = new Set(s); n.delete(title); return n; });
  };

  // Turn a suggested action into a deployed, recurring automation (SAGE designs it).
  const automate = async (suggestion: string) => {
    if (autos[suggestion]?.state === "designing" || autos[suggestion]?.state === "done") return;
    setAutos((a) => ({ ...a, [suggestion]: { state: "designing" } }));
    try {
      const j = await fetch("/api/automation/suggest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suggestion }),
      }).then((r) => r.json());
      setAutos((a) => ({
        ...a,
        [suggestion]: j?.ok ? { state: "done", name: j.data?.name } : { state: "error" },
      }));
    } catch {
      setAutos((a) => ({ ...a, [suggestion]: { state: "error" } }));
    }
  };

  const stopSpeak = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    window.speechSynthesis?.cancel();
    // Stop means stop: without this the next part starts by itself a moment
    // after the pause, which is worse than not stopping at all.
    forgetRest();
    setSpeaking(false);
  }, []);

  /**
   * The only automatic stop: actually leaving.
   *
   * Empty deps, so this runs once on unmount and never on a step change —
   * which is the whole point. Navigating away should not leave SAGE talking to
   * an empty room; clicking "Next" inside the brief should not silence it.
   */
  useEffect(() => () => stopSpeak(), [stopSpeak]);

  const synText = (s: Synthesis) =>
    [s.summary, ...s.connections.slice(0, 3), s.watch.length ? `To watch today: ${s.watch[0]}` : ""].filter(Boolean).join(". ");

  const speakText = useCallback(async (text: string) => {
    setSpeaking(true);
    const audio = await speakLowLatency(text, { fast: true, onended: () => setSpeaking(false) });
    audioRef.current = audio;
    if (!audio) setSpeaking(false); // browser-synth path manages its own end
  }, []);

  const speakSynthesis = () => {
    if (speaking) { stopSpeak(); return; }
    // Speak the distinct short spoken script — the insight + a suggestion —
    // not the on-screen text. Falls back to the summary if unavailable.
    if (syn) speakText(syn.spoken?.trim() || synText(syn));
  };

  const saveBrief = async () => {
    if (!syn || savedNote) return;
    setSavedNote(true);
    const body = [syn.summary, "", ...syn.connections.map((c) => `• ${c}`), "", "Watch: " + syn.watch.join("; ")].join("\n");
    await fetch("/api/note", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: `Morning brief, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date())}`, content: body }),
    }).then((r) => { if (!r.ok) setSavedNote(false); else notifyDataChanged("notes"); }, () => setSavedNote(false));
  };

  const over = !!run.ended || (!!setup && !upNext), now = m.now, left = setup ? leftOf(setup, { ...run, spent: m.spent }) : 0, hm = now ? clock.format(now) : "", ahead = first(life, hm);
  const spent = active ? m.spent[active] ?? 0 : 0, given = (put?.min ?? 1) * 60, total = Object.values(m.spent).reduce((a, b) => a + (b ?? 0), 0);
  const facts = [
    sky && { k: "Outside", v: `${Math.round(sky.temp)}°` },
    health?.today?.sleepHours != null && { k: "Slept", v: `${Math.round(health.today.sleepHours * 10) / 10} h` },
    ahead && { k: `First, ${ahead.at}`, v: ahead.text },
    m.streak > 0 && { k: "In a row", v: `${m.streak} morning${m.streak === 1 ? "" : "s"}` },
  ].filter((x): x is { k: string; v: string } => !!x);

  return (
    <div className="k-page mbp">
      <Scenery plate="dawn">
        <div className="mbp-top">
          <div>
            <h1 className="k-h1">{over ? "Morning done" : !run.began ? "Good morning" : now ? `Done by ${clock.format(new Date(now.getTime() + left * 1000))}` : "This morning"}</h1>
            <p className="k-sub">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(now ?? new Date())}. {over ? (total >= 60 ? `It took ${Math.round(total / 60)} minutes.` : "All of it is behind you.") : setup ? `${Math.round(left / 60)} minutes over ${steps.filter((p) => !run.done.includes(p.id)).length} steps${run.began ? " to go" : ""}.` : ""}</p>
          </div>
          <div className="mbp-do">
            {!over && setup && <button onClick={() => { sound.tick(); m.toggle(); }} className="act go">{m.running ? <><Pause aria-hidden /> Pause</> : <><Play aria-hidden /> {run.began ? "Carry on" : "Begin"}</>}</button>}
            {run.done.length > 0 && <button onClick={() => { m.reset(); setActive(steps[0]?.id ?? null); }} className="act"><RotateCcw aria-hidden /> Start over</button>}
            <button onClick={() => setArranging(!arranging)} aria-expanded={arranging} className="act"><SlidersHorizontal aria-hidden /> Arrange</button>
          </div>
        </div>
        {facts.length > 0 && <dl className="mbp-facts">{facts.map((f) => <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>)}</dl>}
        <nav className="mbp-rail" aria-label="The steps, in order">
          {steps.map((p) => {
            const s = stepOf(p.id), done = run.done.includes(p.id), sec = m.spent[p.id] ?? 0;
            return <button key={p.id} style={{ flexGrow: Math.max(4, p.min) }} className={done ? "done" : ""} aria-current={p.id === active ? "step" : undefined} onClick={() => setActive(p.id)}><i><u style={{ width: `${done ? 100 : Math.min(100, (sec / (p.min * 60)) * 100)}%` }} /></i><b>{done && <Check aria-hidden />}{s.name}</b><small>{p.min} min</small></button>;
          })}
        </nav>
      </Scenery>
      {m.wrong && <p className="k-err" role="alert">{m.wrong}</p>}
      {arranging && setup && <Arrange setup={setup} onSave={m.arrange} onClose={() => setArranging(false)} />}

      <div className="mbp-two">
      <section className="k-card mbp-main" key={active}>
        <header className="mbp-h">
          <h2>{active ? stepOf(active).name : ""}</h2>
          {active && (run.done.includes(active) ? <button className="k-note mbp-undo" onClick={() => m.undo(active)}>Done. Take it back</button> : run.began && <span className={`mbp-clock${spent > given ? " over" : ""}`}>{mmss(spent)}<small> of {put?.min} min</small></span>)}
          {!over && put && <button onClick={() => void next()} className="act go" title="Ctrl or ⌘ and Enter"><Check aria-hidden /> {run.done.includes(put.id) ? "Next" : steps.filter((p) => !run.done.includes(p.id)).length > 1 ? "Done, next" : "Finish"}</button>}
        </header>
        <div className="mb-body">
          {!setup && <Lines n={5} label="Opening your morning" />}
          {active === "plan" && <PlanStep life={life} top={top} />}
          {active === "body" && <BodyStep health={health} />}
          {active === "papers" && <Papers />}
          {active === "write" && <WriteStep run={run} change={m.change} />}
          {loading && ["mail", "code", "watch", "brief"].includes(active ?? "") && <div className="mb-load"><i className="spin-b" /></div>}

          {!loading && active === "mail" && (
            emails === null ? (
              <Standby title="Your mail is not connected" actions={<a className="act go" href="/api/integrations/google">Connect Gmail</a>}>The morning starts with what came in overnight. Everything after this step works without it.</Standby>
            ) : emails && emails.length ? (
              <>
                {(["important", "normal"] as const).map((band) => {
                  const list = emails.filter((e) => (band === "important" ? e.important : !e.important));
                  if (!list.length) return null;
                  return (
                    <div key={band} className="mb-mailsec">
                      <h3>{band === "important" ? "Important" : "Everything else"}<span>{list.length}</span></h3>
                      <div className="mb-list">
                        {list.map((e, i) => (
                          <a key={i} href={e.id ? `https://mail.google.com/mail/u/0/#inbox/${e.id}` : "https://mail.google.com/mail/u/0/#inbox"} target="_blank" rel="noreferrer" className="mb-item">
                            <div className="mb-itop"><span className="mb-from">{e.from}</span></div>
                            <div className="mb-title">{e.subject}</div>
                            <div className="mb-snip">{e.snippet}</div>
                          </a>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : <div className="mb-empty">Nothing unread.</div>
          )}

          {!loading && active === "code" && (
            <div className="mb-lc">
              {lc?.daily ? (
                <a href={lc.daily.link} target="_blank" rel="noreferrer" className="mb-lccard">
                  <span className="mb-lab">Daily challenge</span>
                  <div className="mb-lctitle">{lc.daily.title}</div>
                  <span className={`mb-diff ${lc.daily.difficulty.toLowerCase()}`}>{lc.daily.difficulty}</span>
                  <span className="mb-go">Open on LeetCode <ExternalLink className="size-3" /></span>
                </a>
              ) : <div className="mb-empty">Couldn&apos;t load today&apos;s challenge.</div>}

              {lc?.daily && (
                <Link href={`/code?slug=${lc.daily.link.match(/problems\/([\w-]+)/)?.[1] ?? ""}`} className="mb-lcsolve">
                  <Code2 className="size-3.5" /> Solve it here
                </Link>
              )}
              {lc?.stats ? (
                <div className="mb-stats">
                  <div className="mb-stat"><b>{lc.stats.streak}</b><span>days in a row</span></div>
                  <div className="mb-stat"><b>{lc.stats.solved.all}</b><span>solved</span></div>
                  <div className="mb-stat"><b>{lc.stats.todaySolved}</b><span>today</span></div>
                </div>
              ) : lc && !lc.hasUser ? (
                <p className="mb-hint">Add <code>LEETCODE_USERNAME</code> to see your streak &amp; solved count.</p>
              ) : null}
              {lc?.stats?.calendar && <LeetHeatmap calendar={lc.stats.calendar} />}
            </div>
          )}

          {!loading && active === "watch" && (
            videos && videos.length ? (
              <div className="mb-vids">
                {videos.map((v) => (
                  <div key={v.id} className="mb-vid">
                    {playing === v.id ? (
                      <div className="mb-vidframe">
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1`}
                          title={v.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    ) : (
                      <button className="mb-vidthumb" aria-label={`Play ${v.title}`} onClick={() => setPlaying(v.id)}>
                        <img src={v.thumb} alt="" loading="lazy" />
                        <span className="mb-vidplay"><Play className="size-5" /></span>
                      </button>
                    )}
                    <div className="mb-vidmeta">
                      <div className="mb-vidtitle">{v.title}</div>
                      <div className="mb-vidch">{v.channel}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <div className="mb-empty">No videos right now. Set <code>MORNING_YT_CHANNELS</code> to your favourite channels.</div>
          )}

          {!loading && active === "brief" && (
            syn ? (
              <div className="mb-syn">
                <div className="mb-synhead">
                  <button
                    onClick={() => { setSyn(null); setSynNonce((n) => n + 1); }}
                    title="Write it again from another angle"
                    className="mb-synspeak"
                  >
                    <RotateCcw className="size-3.5" /> Rewrite
                  </button>
                  <button onClick={speakSynthesis} className={cn("mb-synspeak", speaking && "on")}>
                    {speaking ? <Square className="size-3.5" /> : <Volume2 className="size-3.5" />}
                    {speaking ? "Stop" : "Listen"}
                  </button>
                </div>
                <p className="mb-synsum">{syn.summary}</p>

                {syn.connections.length > 0 && (
                  <div className="mb-synsec">
                    <span className="mb-lab">How it touches you</span>
                    <ul className="mb-synlist">
                      {syn.connections.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                )}

                {syn.watch.length > 0 && (
                  <div className="mb-synsec">
                    <div className="mb-synwatchhead">
                      <span className="mb-lab">Watch today</span>
                      <Link href="/markets" className="mb-synmkt"><CandlestickChart className="size-3.5" /> Check Markets</Link>
                    </div>
                    <ul className="mb-synlist">
                      {syn.watch.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                )}

                {syn.actions.length > 0 && (
                  <div className="mb-synsec">
                    <span className="mb-lab">What to do next</span>
                    <div className="mb-synacts">
                      {syn.actions.map((a, i) => {
                        const auto = autos[a];
                        return (
                          <div key={i} className="mb-synactrow">
                            <button onClick={() => addTask(a)} disabled={savedTasks.has(a)} className="mb-synact">
                              {savedTasks.has(a) ? <Check className="size-3.5" /> : <Plus className="size-3.5" />} {a}
                            </button>
                            <button
                              onClick={() => automate(a)}
                              disabled={auto?.state === "designing" || auto?.state === "done"}
                              title="Let SAGE design a recurring automation for this"
                              className={cn("mb-synauto", auto?.state === "done" && "done", auto?.state === "error" && "err")}
                            >
                              {auto?.state === "designing" ? (
                                <><Loader2 className="size-3.5 animate-spin" /> Designing…</>
                              ) : auto?.state === "done" ? (
                                <><Check className="size-3.5" /> Automated</>
                              ) : auto?.state === "error" ? (
                                <><Zap className="size-3.5" /> Retry</>
                              ) : (
                                <><Zap className="size-3.5" /> Automate</>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    {Object.values(autos).some((v) => v.state === "done") && (
                      <Link href="/automations" className="mb-synautolink">
                        <Zap className="size-3" /> See your automations
                      </Link>
                    )}
                  </div>
                )}

                <ResearchPanel seed={[...syn.watch, ...syn.connections].slice(0, 4)} />

                <button onClick={saveBrief} disabled={savedNote} className="mb-synsave">
                  <FileText className="size-3.5" /> {savedNote ? "Saved in the brain" : "Save brief as note"}
                </button>
              </div>
            ) : <div className="mb-empty">Synthesizing your morning…</div>
          )}
        </div>

        {over && <p className="k-note mbp-over">{run.top.length || run.words.some((w) => w.trim()) ? <>What you chose and wrote is in <Link href="/board?today=1">today&rsquo;s page</Link>.</> : "That is all of it."}</p>}
      </section>
      <aside className="k-card mbp-side">
        <Top top={top} />
        <section><h2>Mornings</h2><div className="mbp-past" role="img" aria-label={`${m.past.filter((p) => p.ended).length} mornings finished in the last five weeks`}>{m.past.map((p) => <i key={p.day} className={p.ended ? "full" : p.minutes ? "half" : ""} title={`${p.day}: ${p.ended ? "finished" : p.minutes ? "begun" : "nothing"}${p.minutes ? `, ${p.minutes} min` : ""}`} />)}</div><p className="k-note">{m.streak ? `${m.streak} in a row. ` : ""}{m.usual ? `It usually takes ${m.usual} minutes.` : m.past.some((p) => p.ended) ? "" : "Finish one and it is marked here."}</p></section>
      </aside>
      </div>
    </div>
  );
}

/** GitHub-style activity heatmap of the last ~18 weeks of LeetCode submissions. */
function LeetHeatmap({ calendar }: { calendar: Record<string, number> }) {
  const weeks = 18;
  // The calendar's keys are UTC days (LeetCode buckets them that way), so the
  // axis is stepped in UTC too. Mixing local date arithmetic with
  // toISOString() shifted every cell by a day whenever he opened this between
  // midnight and 05:30 IST — which, for someone solving problems late, is
  // exactly when the heatmap gets looked at.
  const now = new Date();
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  cursor.setUTCDate(cursor.getUTCDate() - (weeks * 7 - 1));
  cursor.setUTCDate(cursor.getUTCDate() - cursor.getUTCDay());   // align to Sunday

  const cols: { day: string; count: number }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: { day: string; count: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const key = cursor.toISOString().slice(0, 10);
      col.push({ day: key, count: calendar[key] ?? 0 });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    cols.push(col);
  }
  const level = (c: number) => (c === 0 ? 0 : c < 2 ? 1 : c < 4 ? 2 : c < 7 ? 3 : 4);
  const shade = ["var(--line)", "rgb(var(--arc-rgb) / .28)", "rgb(var(--arc-rgb) / .5)", "rgb(var(--arc-rgb) / .75)", "var(--arc)"];
  return (
    <div className="mb-heat">
      <span className="mb-lab">The last {weeks} weeks</span>
      <div className="mb-heatgrid">
        {cols.map((col, ci) => (
          <div key={ci} className="mb-heatcol">
            {col.map((cell, ri) => (
              <span key={ri} title={`${cell.day}: ${cell.count} submission${cell.count === 1 ? "" : "s"}`} style={{ background: shade[level(cell.count)] }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
