"use client";

import { SayBox } from "@/features/add/say-box";
import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Brain, Check, ChevronDown, Loader2, Plus, Scale, Swords, Target, Trash2, TrendingDown, TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useKept } from "@/lib/feed";
import { readJson } from "@/lib/share";
import "./decisions.css";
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
 * The decision journal.
 *
 * The list is not the product — the calibration is. So the top of the page is
 * the scoreboard, the middle is anything owed a review, and the archive is
 * last: the order of a thing you are meant to learn from rather than browse.
 */

type Outcome = "right" | "wrong" | "mixed" | "too-early";

interface Decision {
  id: string; title: string; reasoning: string; expectation: string;
  confidence: number; domain: string; decidedAt: string; reviewAt: string;
  alternatives?: string | null;
  outcome?: Outcome | null; whatHappened?: string | null; lesson?: string | null; reviewedAt?: string | null;
}
interface Band { label: string; n: number; claimed: number; actual: number; gap: number }
interface Calibration {
  scored: number; pending: number; hitRate: number; meanConfidence: number;
  overconfidence: number; brier: number | null; bands: Band[];
  byDomain: { domain: string; n: number; hitRate: number; overconfidence: number }[];
  notes: string[];
}

const DOMAINS = ["markets", "career", "study", "health", "money", "life"];
const OUTCOMES: { key: Outcome; label: string }[] = [
  { key: "right", label: "Right" },
  { key: "wrong", label: "Wrong" },
  { key: "mixed", label: "Partly" },
  { key: "too-early", label: "Too early" },
];

interface Advocacy {
  verdict: "push-back" | "sharpen" | "concede";
  strongestCase: string; blindSpot: string; wouldFalsify: string;
  suggestedConfidence: number; why: string; claimed: number; record: string | null;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
/** Empty when there is no date, or not a readable one: a row says nothing rather than "Invalid Date". */
const day = (iso?: string | null) => {
  const d = new Date(iso ?? "");
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" });
};
const sure = (n?: number | null) => (Number.isFinite(n) ? `${n}%` : "–");

/** Default review date: three months out, long enough for most calls to resolve. */
function defaultReview(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 3);
  // Read back in the app's timezone. toISOString() is UTC, so any evening in
  // IST offered a default one day earlier than three months out.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

export function DecisionsView() {
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [due, setDue] = useState<Decision[]>([]);
  const [cal, setCal] = useState<Calibration | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const [draft, setDraft] = useState({
    title: "", reasoning: "", expectation: "", alternatives: "",
    confidence: 70, domain: "markets", reviewAt: defaultReview(),
  });
  const [review, setReview] = useState<{ id: string; outcome: Outcome; whatHappened: string; lesson: string } | null>(null);
  const [advocacy, setAdvocacy] = useState<Advocacy | null>(null);
  const [arguing, setArguing] = useState(false);

  const load = useCallback(async () => {
    const j = await readJson("/api/decisions").catch(() => null);
    if (j?.ok) { setDecisions(j.data.decisions); setDue(j.data.due); setCal(j.data.calibration); }
    else setDecisions([]);
  }, []);
  useKept("/api/decisions", (j: never) => void apply(j));
  useEffect(() => { void load(); }, [load]);

  const apply = (j: { ok?: boolean; data?: { decisions: Decision[]; due: Decision[]; calibration: Calibration } } | null) => {
    if (!j?.ok || !j.data) return false;
    setDecisions(j.data.decisions); setDue(j.data.due); setCal(j.data.calibration);
    return true;
  };

  const add = async () => {
    if (!draft.title.trim() || !draft.expectation.trim() || busy) return;
    setBusy(true);
    const j = await fetch("/api/decisions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...draft, reviewAt: new Date(`${draft.reviewAt}T09:00:00`).toISOString() }),
    }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (apply(j)) {
      setDraft({ title: "", reasoning: "", expectation: "", alternatives: "", confidence: 70, domain: draft.domain, reviewAt: defaultReview() });
      setAdvocacy(null);
      setAdding(false);
    }
  };

  /**
   * Ask SAGE to argue the other side, before committing.
   *
   * Deliberately before saving rather than after: an objection raised once the
   * call is made is a post-mortem, and post-mortems change nothing.
   */
  const argue = async () => {
    if (!draft.title.trim() || !draft.expectation.trim() || arguing) return;
    setArguing(true); setAdvocacy(null);
    const j = await fetch("/api/decisions/advocate", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    }).then((r) => r.json()).catch(() => null);
    setArguing(false);
    if (j?.ok) setAdvocacy(j.data as Advocacy);
  };

  const submitReview = async () => {
    if (!review?.whatHappened.trim() || busy) return;
    setBusy(true);
    const j = await fetch("/api/decisions", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(review),
    }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (apply(j)) setReview(null);
  };

  const remove = async (id: string) => {
    setDecisions((p) => p?.filter((d) => d.id !== id) ?? null);
    await fetch(`/api/decisions?id=${id}`, { method: "DELETE" }).catch(() => {});
    void load();
  };

  const reviewed = decisions?.filter((d) => d.outcome) ?? [];
  const openCalls = decisions?.filter((d) => !d.outcome && !due.some((x) => x.id === d.id)) ?? [];

  return (
    <div className="pg">
      <PageHead
        title={!decisions ? "Decisions" : due.length ? `${due.length} owed a verdict` : openCalls.length ? `${openCalls.length} call${openCalls.length === 1 ? "" : "s"} still open` : "No calls on record"}
        facts={["Written down before you knew.", !!cal?.scored && `${pct(cal.hitRate)} right across ${cal.scored} scored`]}
      >
        <button onClick={() => setAdding((v) => !v)} className={`act${adding ? "" : " go"}`} aria-expanded={adding}><Plus aria-hidden /> Record a call</button>
      </PageHead>

      {/* ── new decision ───────────────────────────────────────────────── */}
      {adding && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="dj-form">
          <SayBox form="decision" place="Taking the Bangalore offer because the team is better. I expect to still be there in a year. 75% sure" onFill={([i]) => setDraft((was) => ({ ...was, ...i.values, confidence: Math.max(50, Math.min(99, Number(i.values.confidence) || was.confidence)) }))} />
          <input
            value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="The call: going long on X, taking the Bangalore offer"
            className="fld dj-in" aria-label="The call"
          />
          <textarea
            aria-label="Why" value={draft.reasoning} onChange={(e) => setDraft({ ...draft, reasoning: e.target.value })}
            placeholder="Why. Write it as you actually think it, not as you'd defend it later."
            rows={3} className="fld dj-in"
          />
          <textarea
            aria-label="What you expect" value={draft.expectation} onChange={(e) => setDraft({ ...draft, expectation: e.target.value })}
            placeholder="What should be true by the review date? Specific enough to be wrong."
            rows={2} className="fld dj-in"
          />
          <input
            aria-label="What you considered instead" value={draft.alternatives} onChange={(e) => setDraft({ ...draft, alternatives: e.target.value })}
            placeholder="What you considered instead (optional)"
            className="fld dj-in"
          />

          <div className="dj-formrow">
            <label className="dj-field">
              <span>Domain</span>
              <select value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value })}>
                {DOMAINS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>

            <label className="dj-field dj-conf">
              <span>Confidence · <b>{draft.confidence}%</b></span>
              <input
                type="range" min={50} max={99} value={draft.confidence}
                onChange={(e) => setDraft({ ...draft, confidence: Number(e.target.value) })}
              />
            </label>

            <label className="dj-field">
              <span>Review on</span>
              <input type="date" value={draft.reviewAt} onChange={(e) => setDraft({ ...draft, reviewAt: e.target.value })} />
            </label>

            <button
              onClick={() => void argue()}
              disabled={arguing || !draft.title.trim() || !draft.expectation.trim()}
              className="act"
              title="Have SAGE put the case against, before you commit"
            >
              {arguing ? <Loader2 className="size-3.5 animate-spin" /> : <Swords className="size-3.5" />} Argue against it
            </button>
            <button onClick={add} disabled={busy || !draft.title.trim() || !draft.expectation.trim()} className="act go">
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Record
            </button>
          </div>
          {advocacy && (
            <div className={cn("dj-advocate", advocacy.verdict)}>
              <span className="dj-verdictlbl">
                {advocacy.verdict === "concede" ? "The reasoning holds"
                  : advocacy.verdict === "sharpen" ? "It holds, but it is not yet scorable"
                  : "I'd push back"}
              </span>

              {advocacy.strongestCase && <p className="dj-case">{advocacy.strongestCase}</p>}
              {advocacy.blindSpot && <p><b>Not mentioned:</b> {advocacy.blindSpot}</p>}
              {advocacy.wouldFalsify && <p><b>What would show you wrong:</b> {advocacy.wouldFalsify}</p>}

              <div className="dj-confadvice">
                {advocacy.suggestedConfidence === advocacy.claimed ? (
                  <span>Confidence looks right at {advocacy.claimed}%.</span>
                ) : (
                  <>
                    <span>
                      {advocacy.claimed}% → <b>{advocacy.suggestedConfidence}%</b> · {advocacy.why}
                    </span>
                    <button
                      onClick={() => setDraft({ ...draft, confidence: advocacy.suggestedConfidence })}
                      className="dj-quickask"
                    >
                      Take it →
                    </button>
                  </>
                )}
              </div>

              {advocacy.record && <p className="dj-record">{advocacy.record}</p>}
            </div>
          )}

          <p className="dj-hint">
            Below 50% isn&apos;t a confidence, it&apos;s the opposite decision — so the slider starts there.
            You&apos;ll get a reminder on the review date.
          </p>
        </motion.div>
      )}

      {decisions && !decisions.length && !adding && (
        <Standby sight="orbits" title="Say it before you find out" actions={<button onClick={() => setAdding(true)} className="act go">Record the first call</button>}>
          Memory turns a 55% hunch into &ldquo;I knew it&rdquo;. This keeps the 55%, and asks you again on the day.
        </Standby>
      )}

      <div className="pg-split dj-split" hidden={!decisions?.length}>
      <div className="pg-stack dj-side">
      {/* ── calibration ────────────────────────────────────────────────── */}
      {cal && (
        <div className="dj-card">
          <div className="dj-cardhead"><Target className="size-3.5" /><h2>Calibration</h2>
            {cal.brier !== null && <span className="dj-avg" title="Mean squared error between confidence and outcome. 0 is perfect, 0.25 is a coin flip.">Brier {cal.brier.toFixed(3)}</span>}
          </div>

          {cal.scored > 0 && (
            <>
              <div className="dj-stats">
                <div className="dj-stat">
                  <b>{pct(cal.hitRate)}</b><span>actually right</span>
                </div>
                <div className="dj-stat">
                  <b>{pct(cal.meanConfidence)}</b><span>average claim</span>
                </div>
                <div className={cn("dj-stat", cal.overconfidence < -0.05 && "bad", cal.overconfidence > 0.05 && "warn")}>
                  <b>
                    {cal.overconfidence < 0 ? <TrendingDown className="inline size-4" /> : <TrendingUp className="inline size-4" />}
                    {" "}{Math.abs(Math.round(cal.overconfidence * 100))}
                  </b>
                  <span>{cal.overconfidence < 0 ? "overconfident" : "underconfident"}</span>
                </div>
              </div>

              {/* Claimed against actual, per confidence band. */}
              <div className="dj-bands">
                {cal.bands.map((b) => (
                  <div key={b.label} className={cn("dj-band", b.n === 0 && "empty")}>
                    <span className="dj-bandlbl">{b.label}</span>
                    <div className="dj-bandtrack">
                      <div className="dj-bandclaim" style={{ width: `${b.claimed * 100}%` }} title={`claimed ${pct(b.claimed)}`} />
                      {b.n > 0 && (
                        <div
                          className={cn("dj-bandactual", b.gap < -0.1 && "under")}
                          style={{ width: `${b.actual * 100}%` }}
                          title={`actually ${pct(b.actual)} across ${b.n}`}
                        />
                      )}
                    </div>
                    <span className="dj-bandn">{b.n || "—"}</span>
                  </div>
                ))}
              </div>
              <p className="dj-legend"><i className="claim" /> claimed <i className="actual" /> actual</p>
            </>
          )}

          {cal.notes.map((n, i) => <p key={i} className="dj-note">{n}</p>)}
        </div>
      )}

      </div>
      <div className="pg-stack dj-list">
      {/* ── due for review ─────────────────────────────────────────────── */}
      {due.length > 0 && (
        <div className="dj-card dj-due">
          <div className="dj-cardhead"><Scale className="size-3.5" /><h2>Owed a verdict</h2><span className="dj-avg">{due.length}</span></div>
          {due.map((d) => (
            <div key={d.id} className="dj-duerow">
              <div className="dj-duetop">
                <span className="dj-duetitle">{d.title}</span>
                <span className="dj-duemeta">{[sure(d.confidence), day(d.decidedAt)].filter((x) => x && x !== "–").join(", ")}</span>
              </div>
              <p className="dj-expect">You expected: {d.expectation}</p>

              {review?.id === d.id ? (
                <div className="dj-reviewform">
                  <div className="dj-outcomes">
                    {OUTCOMES.map((o) => (
                      <button
                        key={o.key}
                        onClick={() => setReview({ ...review, outcome: o.key })}
                        className={cn("dj-outcome", review.outcome === o.key && o.key)}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={review.whatHappened}
                    onChange={(e) => setReview({ ...review, whatHappened: e.target.value })}
                    placeholder="What actually happened?" rows={2} className="fld dj-in"
                  />
                  <input
                    value={review.lesson}
                    onChange={(e) => setReview({ ...review, lesson: e.target.value })}
                    placeholder="What would you do differently? (optional)" className="fld dj-in"
                  />
                  <div className="dj-reviewactions">
                    <button onClick={submitReview} disabled={busy || !review.whatHappened.trim()} className="act go">
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Score it
                    </button>
                    <button onClick={() => setReview(null)} className="dj-cancel">Cancel</button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setReview({ id: d.id, outcome: "right", whatHappened: "", lesson: "" })}
                  className="dj-quickask"
                >
                  Score this one →
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── open calls ─────────────────────────────────────────────────── */}
      {openCalls.length > 0 && (
        <div className="dj-card">
          <div className="dj-cardhead"><Brain className="size-3.5" /><h2>Open</h2><span className="dj-avg">{openCalls.length}</span></div>
          {openCalls.map((d) => (
            <div key={d.id} className="dj-row">
              <span className="dj-conf-chip">{sure(d.confidence)}</span>
              <span className="dj-rowtitle">{d.title}</span>
              <span className="dj-rowdomain">{d.domain}</span>
              <span className="dj-rowdate">{day(d.reviewAt) ? `review ${day(d.reviewAt)}` : "no review date"}</span>
              <button onClick={() => void remove(d.id)} className="cc-del" title="Remove"><Trash2 className="size-3.5" /></button>
            </div>
          ))}
        </div>
      )}

      {/* ── the record ─────────────────────────────────────────────────── */}
      {reviewed.length > 0 && (
        <div className="dj-card">
          <div className="dj-cardhead"><Check className="size-3.5" /><h2>Scored</h2><span className="dj-avg">{reviewed.length}</span></div>
          {reviewed.map((d) => (
            <div key={d.id} className="dj-scored">
              <button className="dj-row dj-rowbtn" onClick={() => setOpen(open === d.id ? null : d.id)}>
                <span className={cn("dj-verdict", d.outcome)}>{d.outcome}</span>
                <span className="dj-conf-chip">{sure(d.confidence)}</span>
                <span className="dj-rowtitle">{d.title}</span>
                <span className="dj-rowdate">{day(d.decidedAt)}</span>
                <ChevronDown className={cn("size-3 shrink-0 transition-transform", open === d.id && "rotate-180")} />
              </button>
              {open === d.id && (
                <div className="dj-detail">
                  {d.reasoning && <p><b>Thinking then:</b> {d.reasoning}</p>}
                  <p><b>Expected:</b> {d.expectation}</p>
                  {d.alternatives && <p><b>Considered instead:</b> {d.alternatives}</p>}
                  {d.whatHappened && <p><b>Happened:</b> {d.whatHappened}</p>}
                  {d.lesson && <p className="dj-lesson"><b>Lesson:</b> {d.lesson}</p>}
                  <button onClick={() => void remove(d.id)} className="dj-cancel">Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      </div>
      </div>
    </div>
  );
}
