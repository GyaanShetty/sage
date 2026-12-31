"use client";

import { SayBox } from "@/features/add/say-box";
import { PageHead } from "@/components/page";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import {
  AlertTriangle, ChevronLeft, ChevronRight, Clock, Loader2, MapPin, Plus, Trash2, X,
} from "lucide-react";
import { layoutSpans } from "./layout";
import { cn } from "@/lib/utils";
import { peek, readJson } from "@/lib/share";
import "./calendar.css";
import { TZ } from "@/lib/config";

/*
 * The shared control styles (.cc-btn, .sectitle, .eis-*) live in
 * features/dashboard/command.css. A CSS import in Next is global once some
 * loaded route pulls it in, so this page looked correct for as long as you
 * arrived from one that already had — and was unstyled on a hard load. The
 * import belongs where the classes are used.
 */
import "@/features/dashboard/command.css";

/**
 * The calendar, as a place rather than a panel.
 *
 * Events were creatable from a strip inside the dashboard and readable in the
 * brief, which covers "what is next" and nothing else. Neither answers "what
 * does the week after next look like", which is the question you ask before
 * agreeing to anything.
 *
 * Two things this is careful about:
 *
 *   - Days are his days. A month grid built from UTC puts events on the wrong
 *     square for everything before 05:30 IST, and a calendar that is wrong
 *     about which day something is on has no reason to exist.
 *   - Feed events are read-only, and look it. An .ics feed is somebody else's
 *     calendar; offering an edit button on a lecture the university publishes
 *     would be offering something that cannot work.
 */

interface Ev {
  id?: string;
  summary: string;
  start: string;
  end: string;
  allDay?: boolean;
  location?: string;
  /** Present only on events from a subscribed feed — the label of that feed. */
  feed?: string;
}
interface Feed { label: string; enabled: boolean; error: string | null }


const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** His calendar day for an instant — never the browser's, never UTC's. */
const dayOf = (iso: string) => DAY_KEY.format(new Date(iso));
const todayKey = () => DAY_KEY.format(new Date());

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/**
 * The squares of a month grid: whole weeks, Monday first.
 *
 * Built from a UTC-noon anchor per day so that adding days never lands on a
 * daylight-saving seam and silently repeats or skips a date.
 */
function monthGrid(year: number, month: number): { key: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month, 1, 12));
  const startOffset = (first.getUTCDay() + 6) % 7;          // Monday = 0
  const cursor = new Date(first);
  cursor.setUTCDate(cursor.getUTCDate() - startOffset);

  const cells: { key: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, "0");
    const d = String(cursor.getUTCDate()).padStart(2, "0");
    cells.push({ key: `${y}-${m}-${d}`, inMonth: cursor.getUTCMonth() === month });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // Six rows is always enough and never wrong, but a trailing week entirely
  // outside the month is just empty space.
  return cells.slice(0, cells.slice(35).every((c) => !c.inMonth) ? 35 : 42);
}

/** The seven day-keys of the week containing `key`, Monday first. */
function weekOf(key: string): string[] {
  const anchor = new Date(`${key}T12:00:00Z`);
  const offset = (anchor.getUTCDay() + 6) % 7;
  anchor.setUTCDate(anchor.getUTCDate() - offset);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    out.push(anchor.toISOString().slice(0, 10));
    anchor.setUTCDate(anchor.getUTCDate() + 1);
  }
  return out;
}

/** Minutes since midnight, in his timezone — the y-axis of a week grid. */
function minutesInto(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/**
 * The whole day, 00:00 to 24:00.
 *
 * This used to start at 07:00 and stop at 23:00, on the reasoning that nobody
 * needs 3am on a timetable. The instinct was right and the implementation was
 * wrong: anything outside that window was not merely out of view, it was
 * *unreachable* — a 06:30 flight or a 23:30 call simply did not exist on the
 * grid, with nothing to indicate something had been hidden.
 *
 * The instinct is preserved by scrolling to the working day on mount, so the
 * default view is unchanged in practice while the early and late hours are
 * still there when he goes looking.
 */
const DAY_START = 0;
const DAY_END = 24 * 60;
const PX_PER_MIN = 0.9;

/** Where the grid opens: early enough to catch a dawn start, without making
 *  him scroll past six empty hours every time. */
const OPEN_AT_MIN = 6 * 60;

/**
 * Colour by what kind of thing it is, from the title.
 *
 * Google lets you colour events by hand and SAGE cannot read those colours
 * through the API, so the next best thing is to infer the category — a week
 * where lectures, training and revision are visually distinct is readable at a
 * glance in a way that one uniform colour never is.
 */
function toneOf(summary: string, feed?: string): string {
  const s = summary.toLowerCase();
  if (/workout|gym|zone|run|boxing|hiit|training|lift/.test(s)) return "body";
  if (/revise|revision|study|read|practice|prep\b/.test(s)) return "study";
  if (/lab|seminar|lecture|class|tutorial/.test(s)) return "class";
  if (/exam|test|interview|deadline|viva|submission/.test(s)) return "sharp";
  return feed ? "feed" : "plain";
}

/**
 * The week, as hours.
 *
 * A month grid answers "which days are busy"; a week answers "when am I
 * free", which is the question a timetable exists for. Events are positioned
 * by their real start and duration rather than listed, so a two-hour lab
 * looks like twice a one-hour lecture — the shape of the day is the
 * information.
 */
function WeekGrid({
  days, byDay, selected, onSelectDay,
}: {
  days: string[];
  byDay: Map<string, Ev[]>;
  selected: string;
  onSelectDay: (key: string) => void;
}) {
  const height = (DAY_END - DAY_START) * PX_PER_MIN;
  const hours: number[] = [];
  for (let m = DAY_START; m <= DAY_END; m += 60) hours.push(m);

  const nowMinutes = minutesInto(new Date().toISOString());
  const today = todayKey();

  /**
   * Open on the working day rather than at midnight.
   *
   * A full-day grid that starts scrolled to 00:00 shows six hours of nothing,
   * which is a worse first impression than the clipped grid this replaced.
   * Scroll to the current hour when it is a sensible one, otherwise to 06:00.
   */
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    // Late in the day, start from whatever is first on it if that still leaves
    // the current hour in view.
    const target = Math.max(OPEN_AT_MIN, Math.min(nowMinutes - 60, DAY_END - el.clientHeight / PX_PER_MIN));
    el.scrollTop = Math.max(0, target * PX_PER_MIN);
    // Once, on mount — re-scrolling as the clock ticks would yank the view
    // out from under him mid-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="wk">
      <div className="wk-head">
        <span className="wk-gutterhead">IST</span>
        {days.map((key) => {
          const d = new Date(`${key}T12:00:00Z`);
          return (
            <button
              key={key}
              onClick={() => onSelectDay(key)}
              className={cn("wk-day", key === today && "today", key === selected && "sel")}
            >
              <span className="wk-dow">{d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span>
              <span className="wk-num">{d.getUTCDate()}</span>
            </button>
          );
        })}
      </div>

      <div className="wk-body" ref={bodyRef} tabIndex={0} role="group" aria-label="The hours of the week">
        <div className="wk-canvas" style={{ height, position: "relative" }}>
        <div className="wk-gutter">
          {hours.map((m) => (
            <span key={m} className="wk-hour" style={{ top: (m - DAY_START) * PX_PER_MIN }}>
              {String(Math.floor(m / 60)).padStart(2, "0")}
            </span>
          ))}
        </div>

        {days.map((key) => {
          const events = (byDay.get(key) ?? []).filter((e) => !e.allDay);
          // Side by side rather than stacked. A minimum length keeps a
          // zero-duration event from collapsing and vanishing from its cluster.
          const placed = layoutSpans(events.map((e) => {
            const s0 = minutesInto(e.start);
            return { start: s0, end: Math.max(e.end ? minutesInto(e.end) : s0 + 60, s0 + 20) };
          }));
          return (
            <div key={key} className={cn("wk-col", key === selected && "sel")} onClick={() => onSelectDay(key)}>
              {hours.map((m) => (
                <span key={m} className="wk-line" style={{ top: (m - DAY_START) * PX_PER_MIN }} />
              ))}

              {/* Where we are, right now. */}
              {key === today && nowMinutes >= DAY_START && nowMinutes <= DAY_END && (
                <span className="wk-now" style={{ top: (nowMinutes - DAY_START) * PX_PER_MIN }} />
              )}

              {events.map((e, i) => {
                const startM = minutesInto(e.start);
                const endM = e.end ? minutesInto(e.end) : startM + 60;
                // The window is the whole day now, so this only guards the
                // genuinely odd case of an event crossing midnight.
                const top = Math.max(0, (startM - DAY_START) * PX_PER_MIN);
                const raw = (Math.max(endM, startM + 20) - Math.max(startM, DAY_START)) * PX_PER_MIN;
                const h = Math.min(raw, height - top);
                if (h <= 0) return null;

                return (
                  <div
                    key={e.id ?? i}
                    className={cn("wk-ev", toneOf(e.summary, e.feed))}
                    style={{
                      top, height: h,
                      left: `calc(${(placed[i]?.left ?? 0) * 100}% + 2px)`,
                      width: `calc(${(placed[i]?.width ?? 1) * 100}% - 4px)`,
                    }}
                    title={`${e.summary} · ${timeOf(e.start)}`}
                  >
                    <b>{e.summary}</b>
                    {h > 34 && <i>{timeOf(e.start)}{e.end ? `–${timeOf(e.end)}` : ""}</i>}
                  </div>
                );
              })}
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}

export function CalendarView() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [events, setEvents] = useState<Ev[]>([]);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [lead, setLead] = useState(15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(todayKey());
  /**
   * Week is the default because it is the view a timetable lives in — a month
   * grid tells you which days are busy, a week tells you when you are free.
   */
  const [view, setView] = useState<"week" | "month">("week");

  const [draft, setDraft] = useState({ summary: "", time: "09:00", minutes: 60, location: "", allDay: false });
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const cells = useMemo(() => monthGrid(year, month), [year, month]);

  const load = useCallback(async () => {
    setLoading(true);
    // A little either side of the grid, so events that spill in from the
    // neighbouring month still appear on the squares that show them.
    const from = new Date(Date.UTC(year, month, 1, 12));
    from.setUTCDate(from.getUTCDate() - 10);
    const to = new Date(Date.UTC(year, month + 1, 1, 12));
    to.setUTCDate(to.getUTCDate() + 10);

    const url = `/api/calendar?from=${from.toISOString()}&to=${to.toISOString()}`, was = peek(url)?.json as { ok?: boolean; data: { events?: Ev[]; feeds?: never[]; lead?: number } } | undefined;
    if (was?.ok) { setEvents(was.data.events ?? []); setFeeds(was.data.feeds ?? []); setLead(was.data.lead ?? 15); }
    const j = await readJson(url).catch(() => null);
    setLoading(false);

    if (j?.ok) {
      setEvents(j.data.events ?? []);
      setFeeds(j.data.feeds ?? []);
      setLead(j.data.lead ?? 15);
      setError(null);
    } else {
      setError(j?.error ?? "Couldn't read your calendar.");
    }
  }, [year, month]);
  useEffect(() => { void load(); }, [load]);

  const byDay = useMemo(() => {
    const map = new Map<string, Ev[]>();
    for (const e of events) {
      // An all-day event's date is already a plain date; converting it through
      // a timezone would shift it a day.
      const key = e.allDay ? e.start.slice(0, 10) : dayOf(e.start);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.allDay === b.allDay ? a.start.localeCompare(b.start) : a.allDay ? -1 : 1));
    }
    return map;
  }, [events]);

  const step = (by: number) => {
    if (view === "week") {
      // A week view that pages by month would skip five days at a time.
      const d = new Date(`${selected}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + by * 7);
      const key = d.toISOString().slice(0, 10);
      setSelected(key);
      setYear(d.getUTCFullYear());
      setMonth(d.getUTCMonth());
      return;
    }
    const d = new Date(Date.UTC(year, month + by, 1, 12));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth());
  };

  const create = async () => {
    if (!draft.summary.trim() || saving) return;
    setSaving(true);

    // The selected square is a date in his timezone; the time is wall-clock.
    // Sending the pair as a naive local string and letting the API attach the
    // timezone keeps the two from disagreeing.
    const startLocal = `${selected}T${draft.allDay ? "00:00" : draft.time}:00`;
    const start = new Date(`${startLocal}+05:30`).toISOString();
    const end = new Date(new Date(start).getTime() + Math.max(5, draft.minutes) * 60_000).toISOString();

    const j = await fetch("/api/calendar", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        summary: draft.summary.trim(),
        start, end,
        allDay: draft.allDay,
        ...(draft.location.trim() ? { location: draft.location.trim() } : {}),
      }),
    }).then((r) => r.json()).catch(() => null);
    setSaving(false);

    if (j?.ok) {
      setDraft({ summary: "", time: draft.time, minutes: draft.minutes, location: "", allDay: false });
      setFormOpen(false);
      void load();
    } else {
      setError(j?.error ?? "Couldn't add that event.");
    }
  };

  const remove = async (id?: string) => {
    if (!id) return;
    setEvents((p) => p.filter((e) => e.id !== id));
    await fetch("/api/calendar", {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
    void load();
  };

  const selectedEvents = byDay.get(selected) ?? [];
  const monthLabel = new Date(Date.UTC(year, month, 1, 12))
    .toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="pg calp">
      <PageHead title={monthLabel} facts={[loading ? "Reading your calendars" : `${selectedEvents.length || "Nothing"} on ${new Date(`${selected}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`]}>
        <button onClick={() => step(-1)} aria-label="Previous month" className="act icon"><ChevronLeft aria-hidden /></button>
        <button onClick={() => { const t = new Date(); setYear(t.getFullYear()); setMonth(t.getMonth()); setSelected(todayKey()); }} className="act">Today</button>
        <button onClick={() => step(1)} aria-label="Next month" className="act icon"><ChevronRight aria-hidden /></button>
        <div className="pick" role="group" aria-label="View">
          <button onClick={() => setView("week")} aria-pressed={view === "week"}>Week</button>
          <button onClick={() => setView("month")} aria-pressed={view === "month"}>Month</button>
        </div>
      </PageHead>

      {error && <p className="cal-err"><AlertTriangle className="inline size-3.5" /> {error}</p>}

      {feeds.length > 0 && (
        <div className="cal-feeds">
          <span className="cal-feedlbl">Reading</span>
          <span className="cal-feed own">Google</span>
          {feeds.map((f) => (
            <span key={f.label} className={cn("cal-feed", !f.enabled && "off", f.error && "bad")}>
              {f.label}{f.error ? " · unreadable" : f.enabled ? "" : " · off"}
            </span>
          ))}
        </div>
      )}

      <div className="pg-split">
      {view === "week" ? (
        <WeekGrid
          days={weekOf(selected)}
          byDay={byDay}
          selected={selected}
          onSelectDay={setSelected}
        />
      ) : (
      <div className="cal-grid">
        {WEEKDAYS.map((d) => <span key={d} className="cal-dow">{d}</span>)}

        {cells.map(({ key, inMonth }) => {
          const dayEvents = byDay.get(key) ?? [];
          const isToday = key === todayKey();
          return (
            <button
              key={key}
              onClick={() => { setSelected(key); setFormOpen(false); }}
              className={cn(
                "cal-cell",
                !inMonth && "dim",
                isToday && "today",
                selected === key && "selected",
              )}
            >
              <span className="cal-date">{Number(key.slice(8, 10))}</span>
              <span className="cal-events">
                {dayEvents.slice(0, 3).map((e, i) => (
                  <span key={i} className={cn("cal-chip", e.feed && "feed", e.allDay && "allday")}>
                    {!e.allDay && <i>{timeOf(e.start)}</i>} {e.summary}
                  </span>
                ))}
                {dayEvents.length > 3 && <span className="cal-more">+{dayEvents.length - 3} more</span>}
              </span>
            </button>
          );
        })}
      </div>
      )}

      {/* ── the selected day ───────────────────────────────────────────── */}
      <div className="cal-day">
        <div className="cal-dayhead">
          <h2>
            {new Date(`${selected}T12:00:00Z`).toLocaleDateString("en-GB", {
              weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
            })}
          </h2>
          <span className="cal-daycount">
            {selectedEvents.length === 0 ? "nothing scheduled" : `${selectedEvents.length} event${selectedEvents.length === 1 ? "" : "s"}`}
          </span>
          <button onClick={() => setFormOpen((s) => !s)} className="act go">
            {formOpen ? <X className="size-3.5" /> : <Plus className="size-3.5" />} {formOpen ? "Cancel" : "Add"}
          </button>
        </div>

        {formOpen && (
          <>
          <SayBox form="event" place="Dentist Tuesday at 4 for half an hour, or a photo of the invite" onFill={([i]) => { const v = i.values, d = v.start ? new Date(String(v.start).length === 10 ? `${v.start}T09:00` : String(v.start)) : null, two = (n: number) => String(n).padStart(2, "0"); if (d) setSelected(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`); setDraft((was) => ({ ...was, summary: String(v.summary ?? was.summary), location: String(v.location ?? was.location), minutes: Number(v.minutes) || was.minutes, ...(d ? { time: `${two(d.getHours())}:${two(d.getMinutes())}`, allDay: false } : {}) })); }} />
          <div className="cal-form">
            <input
              value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && void create()}
              placeholder="What is it?" aria-label="What is it" className="fld cal-grow"
            />
            {!draft.allDay && (
              <>
                <input
                  type="time" aria-label="Starts at" value={draft.time}
                  onChange={(e) => setDraft({ ...draft, time: e.target.value })}
                  className="fld"
                />
                <input
                  type="number" aria-label="Minutes" min={5} step={5} value={draft.minutes}
                  onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) })}
                  className="fld cal-mins" title="Minutes"
                />
              </>
            )}
            <input
              value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              placeholder="Where (optional)" aria-label="Where" className="fld"
            />
            <label className="cal-check">
              <input
                type="checkbox" checked={draft.allDay}
                onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })}
              />
              All day
            </label>
            <button onClick={() => void create()} disabled={saving || !draft.summary.trim()} className="act go">
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />} Add
            </button>
          </div>
          </>
        )}

        {selectedEvents.length === 0 && !formOpen && (
          <p className="cal-empty">Nothing on this day.</p>
        )}

        <div className="cal-list">
          {selectedEvents.map((e, i) => (
            <div key={e.id ?? i} className="cal-row">
              <span className="cal-when">
                {e.allDay ? "all day" : `${timeOf(e.start)}${e.end ? `–${timeOf(e.end)}` : ""}`}
              </span>
              <span className="cal-title">
                {e.summary}
                {e.feed && <em className="cal-src">{e.feed}</em>}
              </span>
              {e.location && <span className="cal-where"><MapPin className="size-3" /> {e.location}</span>}
              {/* Feed events belong to someone else's calendar — no delete. */}
              {e.feed ? (
                <span className="cal-readonly" title="From a subscribed calendar — edit it at the source">read-only</span>
              ) : (
                <button onClick={() => void remove(e.id)} className="cc-del" title="Remove"><Trash2 className="size-3.5" /></button>
              )}
            </div>
          ))}
        </div>

        <p className="cal-hint">
          <Clock className="inline size-3" /> Every timed event here gets a nudge {lead} minutes
          before it starts, subscribed calendars included.
        </p>
      </div>
      </div>
    </div>
  );
}
