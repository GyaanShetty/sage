"use client";

import { SayBox } from "@/features/add/say-box";
import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Plus, RefreshCw, Trash2, ChevronLeft, ChevronRight, Sparkles, Loader2, Calendar, X, Paperclip, FileText, Download, Save, Maximize2, ExternalLink, Inbox,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useKept } from "@/lib/feed";
import { readJson } from "@/lib/share";
import "@/features/dashboard/command.css";
import { Acquiring } from "@/components/ui/acquiring";
import { asArray } from "@/lib/as-array";
import { companyFromSender, alreadyTracked } from "@/core/career/inbox";

const STAGES = ["applied", "assessment", "interview", "offer", "rejected"] as const;
type Stage = (typeof STAGES)[number];
const STAGE_META: Record<Stage, { label: string; color: string }> = {
  applied: { label: "Applied", color: "#959595" },
  assessment: { label: "Assessment / OA", color: "#888888" },
  interview: { label: "Interview", color: "#f4f5f7" },
  offer: { label: "Offer", color: "#b4b4b4" },
  rejected: { label: "Closed", color: "#8a8a90" },
};

interface Attachment { name: string; path: string; size: number; addedAt: string }
interface App { id: string; company: string; role: string; stage: Stage; deadline?: string | null; notes?: string | null; attachments?: Attachment[]; source: string }
interface Prep { overview: string; recentNews: string[]; likelyQuestions: string[]; yourFit: string; tips: string[] }
interface Insight { id: string; daysInStage: number; stale: boolean; daysToDeadline: number | null }
interface Funnel { total: number; interviewRate: number; offerRate: number; medianDaysToInterview: number | null }
interface Opp {
  id: string; kinds: string[]; subject: string; from: string; receivedAt: string;
  links: string[]; deadline: string | null; score: number; source: "gmail" | "outlook";
}

/** Everything the strip needs to say about a mail, in the order it matters. */
const KIND_META: Record<string, { label: string; color: string }> = {
  deadline: { label: "Deadline", color: "#888888" },
  interview: { label: "Interview", color: "#f4f5f7" },
  form: { label: "Form", color: "#959595" },
  internship: { label: "Internship", color: "#b4b4b4" },
};


export function CareerView() {
  const [apps, setApps] = useState<App[] | null>(null);
  const [insights, setInsights] = useState<Record<string, Insight>>({});
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [scanning, setScanning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [nc, setNc] = useState({ company: "", role: "" });
  const [prepFor, setPrepFor] = useState<App | null>(null);
  const [prep, setPrep] = useState<Prep | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
  const [openApp, setOpenApp] = useState<App | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [opps, setOpps] = useState<Opp[] | null>(null);
  const [boxes, setBoxes] = useState<{ gmail: boolean; outlook: boolean }>({ gmail: true, outlook: true });
  const [dismissed, setDismissed] = useState<string[]>([]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const show = useCallback((j: any) => {
    setApps(asArray(j?.data));
    setFunnel(j?.funnel ?? null);
    setInsights(Object.fromEntries(((j?.insights ?? []) as Insight[]).map((i) => [i.id, i])));
  }, []);
  const load = useCallback(async () => {
    show(await readJson("/api/career").catch(() => null));
  }, [show]);
  useKept("/api/career", show);
  useEffect(() => { load(); }, [load]);

  /**
   * The opportunities feed, loaded separately from the board.
   *
   * Two live mailboxes are slower than one database read, and the pipeline
   * must not wait on them to paint.
   */
  const loadOpps = useCallback(async () => {
    const j = await readJson("/api/career/opportunities").catch(() => null);
    setOpps(asArray(j?.data?.opportunities));
    setBoxes({ gmail: j?.data?.gmail !== false, outlook: j?.data?.outlook !== false });
  }, []);
  useEffect(() => { loadOpps(); }, [loadOpps]);

  /** Track prefills the add form — it never saves a guess silently. */
  const track = (o: Opp) => {
    setNc({ company: companyFromSender(o.from), role: o.subject.slice(0, 80) });
    setAdding(true);
    setDismissed((d) => [...d, o.id]);
  };

  const scan = async () => {
    setScanning(true);
    const j = await fetch("/api/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "scan" }) }).then((r) => r.json()).catch(() => null);
    setScanning(false);
    if (j?.data) setToast(`Scan complete — ${j.data.added} added, ${j.data.updated} updated`);
    setTimeout(() => setToast(null), 4000);
    load();
  };

  const move = async (a: App, dir: number) => {
    const i = STAGES.indexOf(a.stage);
    const stage = STAGES[Math.max(0, Math.min(STAGES.length - 1, i + dir))];
    setApps((p) => p?.map((x) => (x.id === a.id ? { ...x, stage } : x)) ?? p);
    await fetch("/api/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: a.id, stage }) });
  };

  const remove = async (id: string) => {
    setApps((p) => p?.filter((x) => x.id !== id) ?? p);
    await fetch(`/api/career?id=${id}`, { method: "DELETE" });
  };

  const add = async () => {
    if (!nc.company.trim()) return;
    setAdding(false);
    await fetch("/api/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ company: nc.company.trim(), role: nc.role.trim() || "—", stage: "applied", source: "manual" }) });
    setNc({ company: "", role: "" });
    load();
  };

  const open = (a: App) => { setOpenApp(a); setNoteDraft(a.notes ?? ""); };

  const saveNote = async () => {
    if (!openApp) return;
    setSavingNote(true);
    await fetch("/api/career", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: openApp.id, notes: noteDraft }) });
    setSavingNote(false);
    setApps((p) => p?.map((x) => (x.id === openApp.id ? { ...x, notes: noteDraft } : x)) ?? p);
    setOpenApp((o) => (o ? { ...o, notes: noteDraft } : o));
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length || !openApp) return;
    setUploading(true);
    let latest = openApp.attachments ?? [];
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append("appId", openApp.id);
      fd.append("file", file);
      const j = await fetch("/api/career/attach", { method: "POST", body: fd }).then((r) => r.json()).catch(() => null);
      if (j?.data?.attachments) latest = j.data.attachments;
    }
    setUploading(false);
    setOpenApp((o) => (o ? { ...o, attachments: latest } : o));
    setApps((p) => p?.map((x) => (x.id === openApp.id ? { ...x, attachments: latest } : x)) ?? p);
  };

  const removeAttachment = async (path: string) => {
    if (!openApp) return;
    const j = await fetch(`/api/career/attach?appId=${openApp.id}&path=${encodeURIComponent(path)}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    const latest = j?.data?.attachments ?? (openApp.attachments ?? []).filter((a) => a.path !== path);
    setOpenApp((o) => (o ? { ...o, attachments: latest } : o));
    setApps((p) => p?.map((x) => (x.id === openApp.id ? { ...x, attachments: latest } : x)) ?? p);
  };

  const openPrep = async (a: App) => {
    setPrepFor(a); setPrep(null); setPrepLoading(true);
    const j = await fetch("/api/career/prep", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ company: a.company, role: a.role }) }).then((r) => r.json()).catch(() => null);
    setPrep(j?.data ?? null); setPrepLoading(false);
  };

  const counts = STAGES.map((s) => apps?.filter((a) => a.stage === s).length ?? 0);
  const active = (apps ?? []).filter((a) => a.stage !== "rejected").length;
  const staleCount = Object.values(insights).filter((i) => i.stale).length;

  return (
    <div className="pg">
      <PageHead
        title={!apps ? "Career" : !apps.length ? "No applications yet" : staleCount ? `${staleCount} gone quiet` : `${active} in play`}
        facts={[
          !!apps?.length && `${active} active`,
          !boxes.gmail && "Gmail is not connected",
          !!apps?.some((a) => a.stage === "offer") && `${apps.filter((a) => a.stage === "offer").length} offers`,
          !!funnel?.total && `${Math.round(funnel.interviewRate * 100)}% reach an interview`,
          !!funnel?.total && funnel.medianDaysToInterview !== null && `about ${funnel.medianDaysToInterview} days to get there`,
        ]}
      >
        <button onClick={() => setAdding((v) => !v)} className="act" aria-expanded={adding}><Plus aria-hidden /> Add</button>
        <button onClick={scan} disabled={scanning} className="act go">{scanning ? <i className="spin-b" /> : <RefreshCw aria-hidden />} Scan inbox</button>
      </PageHead>

      <AnimatePresence>
        {toast && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="cc-toast">{toast}</motion.div>}
        {adding && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden cc-new">
            <SayBox form="application" place="Applied to Zerodha for a backend internship, or a photo of the post" onFill={([i]) => setNc((was) => ({ company: String(i.values.company ?? was.company), role: String(i.values.role ?? was.role) }))} />
            <div className="cc-addform">
              <input className="fld" value={nc.company} onChange={(e) => setNc({ ...nc, company: e.target.value })} placeholder="Company" aria-label="Company" />
              <input className="fld" value={nc.role} onChange={(e) => setNc({ ...nc, role: e.target.value })} placeholder="Role or programme" aria-label="Role or programme" onKeyDown={(e) => e.key === "Enter" && add()} />
              <button onClick={add} className="act go">Add</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/*
        Opportunities — above the pipeline, because these are the ones with
        clocks on them. Extracted from mail by rules in core/career/inbox.ts,
        never generated: a hallucinated deadline in a career tracker is a wrong
        answer that looks exactly like a right one.
      */}
      {(() => {
        const live = (opps ?? []).filter((o) => !dismissed.includes(o.id) && !alreadyTracked(o, apps ?? []));
        if (!live.length) return null;
        return (
          <div className="cc-opps">
            <div className="cc-oppshead">
              <Inbox className="size-3.5" />
              <span>Opportunities in your mail</span>
              <span className="cc-oppscount">{live.length}</span>
            </div>
            <div className="cc-oppsrow">
              {live.map((o) => {
                const days = o.deadline
                  ? Math.round((new Date(o.deadline).getTime() - Date.now()) / 86400000)
                  : null;
                return (
                  <div key={o.id} className="cc-opp">
                    <div className="cc-oppkinds">
                      {o.kinds.filter((k) => KIND_META[k]).map((k) => (
                        <span key={k} className="cc-oppkind" style={{ ["--c" as string]: KIND_META[k].color }}>{KIND_META[k].label}</span>
                      ))}
                      <span className="cc-oppsrc">{o.source}</span>
                    </div>
                    <div className="cc-oppsubj">{o.subject}</div>
                    <div className="cc-oppfrom">{o.from}</div>
                    {o.deadline && days !== null && (
                      <div className={cn("cc-deadline", days >= 0 && days <= 3 && "urgent", days < 0 && "passed")}>
                        <Calendar className="size-3" />
                        {new Date(o.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                        {days >= 0 && days <= 3 && <b>{days === 0 ? ", today" : days === 1 ? ", tomorrow" : `, in ${days} days`}</b>}
                        {days < 0 && <b> passed</b>}
                      </div>
                    )}
                    <div className="cc-oppbtns">
                      <button onClick={() => track(o)} className="act go">Track →</button>
                      {o.links[0] && (
                        <a href={o.links[0]} target="_blank" rel="noreferrer" className="act" title={o.links[0]}>
                          <ExternalLink className="size-3.5" /> Open
                        </a>
                      )}
                      <button onClick={() => setDismissed((d) => [...d, o.id])} className="act icon" title="Not an opportunity"><X className="size-3.5" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      <div className="cc-board" hidden={apps?.length === 0}>
        {STAGES.map((s, si) => (
          <div key={s} className="cc-col">
            <div className="cc-colhead" style={{ ["--c" as string]: STAGE_META[s].color }}>
              <span className="cc-dot" style={{ background: STAGE_META[s].color }} />
              {STAGE_META[s].label}<span className="cc-count">{counts[si]}</span>
            </div>
            <div className="cc-cards">
              {apps === null && <Acquiring label="your applications" />}
              {apps?.filter((a) => a.stage === s).map((a) => (
                <div key={a.id} className="cc-card">
                  <div className="cc-cardtop" onClick={() => open(a)}>
                    <div className="cc-company">{a.company} {(a.attachments?.length ?? 0) > 0 && <span className="cc-clip"><Paperclip className="size-3" />{a.attachments!.length}</span>}</div>
                    <div className="cc-role">{a.role}</div>
                    {a.deadline && (() => {
                      const d = insights[a.id]?.daysToDeadline;
                      const urgent = d !== null && d !== undefined && d >= 0 && d <= 3;
                      const passed = d !== null && d !== undefined && d < 0;
                      return (
                        <div className={cn("cc-deadline", urgent && "urgent", passed && "passed")}>
                          <Calendar className="size-3" />
                          {new Date(a.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                          {urgent && <b>{d === 0 ? ", today" : d === 1 ? ", tomorrow" : `, in ${d} days`}</b>}
                          {passed && <b> passed</b>}
                        </div>
                      );
                    })()}
                    {/* How long it has sat here. A pipeline without ages hides
                        the applications that have quietly gone nowhere. */}
                    {insights[a.id] && (
                      <div className={cn("cc-age", insights[a.id].stale && "stale")}>
                        {insights[a.id].daysInStage === 0 ? "today" : `${insights[a.id].daysInStage}d in ${a.stage}`}
                        {insights[a.id].stale && " · quiet"}
                      </div>
                    )}
                    <span className="cc-openhint"><Maximize2 className="size-3" /></span>
                  </div>
                  {/* cc-cardtop end */}
                  <div className="cc-cardbtns">
                    <button onClick={() => move(a, -1)} disabled={si === 0} title="Back"><ChevronLeft className="size-3.5" /></button>
                    <button onClick={() => move(a, 1)} disabled={si === STAGES.length - 1} title="Advance"><ChevronRight className="size-3.5" /></button>
                    {(s === "interview" || s === "assessment") && <button onClick={() => openPrep(a)} title="Prep me" className="cc-prep"><Sparkles className="size-3.5" /></button>}
                    <button onClick={() => remove(a.id)} title="Remove" className="cc-del"><Trash2 className="size-3.5" /></button>
                  </div>
                </div>
              ))}
              {apps && counts[si] === 0 && <p className="cc-empty">—</p>}
            </div>
          </div>
        ))}
      </div>

      {apps && apps.length === 0 && (
        <Standby title="Nothing in the pipeline" actions={<><button onClick={scan} disabled={scanning} className="act go">Scan inbox</button><button onClick={() => setAdding(true)} className="act">Add one by hand</button></>}>
          SAGE reads Gmail and Outlook for applications, assessments and offers, and keeps the deadlines.
        </Standby>
      )}

      {/* detail drawer — notes + attachments */}
      <AnimatePresence>
        {openApp && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="cc-prepwrap" onClick={() => setOpenApp(null)}>
            <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} className="cc-prepdrawer" onClick={(e) => e.stopPropagation()}>
              <div className="cc-prephead">
                <div><span className="lbl !text-[12px]">{STAGE_META[openApp.stage].label}</span><h3>{openApp.company}</h3><span className="cc-role">{openApp.role}</span></div>
                <button onClick={() => setOpenApp(null)}><X className="size-4" /></button>
              </div>

              <div className="cc-prepbody">
                <div className="cc-prepsec">
                  <span className="lbl !text-[12px]">Notes</span>
                  <textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Anything to remember — recruiter name, referral, prep notes, deadlines…" rows={6} className="cc-notes" />
                  <button onClick={saveNote} disabled={savingNote} className="act go" style={{ alignSelf: "flex-start" }}>{savingNote ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />} Save notes</button>
                </div>

                <div className="cc-prepsec">
                  <span className="lbl !text-[12px]">Documents</span>
                  <div className="cc-files">
                    {(openApp.attachments ?? []).map((f) => (
                      <div key={f.path} className="cc-file">
                        <FileText className="size-4 shrink-0" style={{ color: "var(--live)" }} />
                        <a href={`/api/career/attach?path=${encodeURIComponent(f.path)}`} target="_blank" rel="noreferrer" className="cc-fname">{f.name}</a>
                        <span className="cc-fsize">{(f.size / 1024).toFixed(0)} KB</span>
                        <a href={`/api/career/attach?path=${encodeURIComponent(f.path)}`} target="_blank" rel="noreferrer" title="Open" className="cc-ficon"><Download className="size-3.5" /></a>
                        <button onClick={() => removeAttachment(f.path)} title="Remove" className="cc-ficon cc-del"><Trash2 className="size-3.5" /></button>
                      </div>
                    ))}
                    {(openApp.attachments?.length ?? 0) === 0 && <p className="cc-empty" style={{ padding: 0 }}>No documents yet.</p>}
                  </div>
                  <label className="cc-upload">
                    {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />} Add PDF / doc / anything
                    <input type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
                  </label>
                </div>

                {(openApp.stage === "interview" || openApp.stage === "assessment") && (
                  <button onClick={() => { const a = openApp; setOpenApp(null); openPrep(a); }} className="act go" style={{ alignSelf: "flex-start" }}><Sparkles className="size-3.5" /> Prep me for this</button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* prep drawer */}
      <AnimatePresence>
        {prepFor && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="cc-prepwrap" onClick={() => setPrepFor(null)}>
            <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} className="cc-prepdrawer" onClick={(e) => e.stopPropagation()}>
              <div className="cc-prephead">
                <div><span className="lbl !text-[12px]">Interview prep</span><h3>{prepFor.company}</h3><span className="cc-role">{prepFor.role}</span></div>
                <button onClick={() => setPrepFor(null)}><X className="size-4" /></button>
              </div>
              {prepLoading && <div className="mb-load"><Loader2 className="size-5 animate-spin" /> <span style={{ marginLeft: 10, fontSize: 12 }}>Researching {prepFor.company}…</span></div>}
              {prep && (
                <div className="cc-prepbody">
                  <p className="cc-prepsum">{prep.overview}</p>
                  <Section title="Recent news" items={prep.recentNews} />
                  <div className="cc-prepsec"><span className="lbl !text-[12px]">Your fit</span><p>{prep.yourFit}</p></div>
                  <Section title="Likely questions" items={prep.likelyQuestions} ordered />
                  <Section title="Tips" items={prep.tips} />
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Section({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  if (!items?.length) return null;
  return (
    <div className="cc-prepsec">
      <span className="lbl !text-[12px]">{title}</span>
      <ul className={cn("cc-preplist", ordered && "ord")}>{items.map((t, i) => <li key={i}>{ordered && <b>{i + 1}.</b>} {t}</li>)}</ul>
    </div>
  );
}
