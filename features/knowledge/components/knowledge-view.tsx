"use client";

import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Papers } from "./papers";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, Globe, Loader2, Trash2, Upload, AlertCircle } from "lucide-react";
import { GlassPanel } from "@/components/ui/glass-panel";

export interface SourceItem {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  status: string;
  createdAt: string;
  metadata: { chunkCount?: number };
}

export function KnowledgeView({ sources }: { sources: SourceItem[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const ingest = async (body: BodyInit, isForm = false) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        ...(isForm ? {} : { headers: { "content-type": "application/json" } }),
        body,
      });
      const json = await res.json();
      if (!json.ok) setError(json.error);
      else setUrl("");
      router.refresh();
    } catch {
      setError("Ingestion failed");
    } finally {
      setBusy(false);
    }
  };

  const addUrl = () => {
    if (!url.trim() || busy) return;
    ingest(JSON.stringify({ url: url.trim() }));
  };

  const addFile = (file: File) => {
    const form = new FormData();
    form.append("file", file);
    ingest(form, true);
  };

  const remove = async (id: string) => {
    await fetch(`/api/source/${id}`, { method: "DELETE" });
    router.refresh();
  };

  return (
    <div className="pg">
      <PageHead title={sources.length ? `${sources.length} thing${sources.length === 1 ? "" : "s"} read` : "Nothing read yet"} facts={["Ask about any of it in Chat.", sources.some((x) => x.status === "processing") && `${sources.filter((x) => x.status === "processing").length} being read now`]}>
          <input className="fld kn-url" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addUrl()} placeholder="Paste an article link" aria-label="Article link" />
          <button onClick={addUrl} disabled={busy || !url.trim()} className="act go">{busy ? <i className="spin-b" /> : <Globe aria-hidden />} Read it</button>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="act"><Upload aria-hidden /> PDF</button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf"
            hidden
            onChange={(e) => e.target.files?.[0] && addFile(e.target.files[0])}
          />
      </PageHead>

      {error && <p role="alert" className="flex items-center gap-2 text-sm text-[var(--down)]"><AlertCircle className="size-4" /> {error}</p>}

      <div className="pg-split">
        <div className={sources.length ? "pg-cards" : "pg-stack"}>
          <AnimatePresence initial={false}>
            {sources.length === 0 && <Standby sight="plotter" key="none" title="The shelf is empty">Paste a link, drop a PDF, or find a paper. It is read once and can be quoted from then on.</Standby>}
            {sources.map((source) => (
              <motion.div
                key={source.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
              >
                <GlassPanel className="group flex items-center gap-3 p-4">
                  {source.kind === "pdf" ? (
                    <FileText className="size-4 shrink-0 text-muted" />
                  ) : (
                    <Globe className="size-4 shrink-0 text-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{source.title}</p>
                    <p className="text-xs text-subtle">
                      {source.status === "ready"
                        ? source.metadata?.chunkCount ? `${source.metadata.chunkCount} passages` : "Read"
                        : source.status}
                    </p>
                  </div>
                  {source.status === "processing" && (
                    <Loader2 className="size-4 animate-spin text-accent" />
                  )}
                  <button
                    aria-label={`Remove ${source.title}`}
                    onClick={() => remove(source.id)}
                    className="rounded-md p-1.5 text-subtle opacity-0 transition-all hover:bg-glass-strong hover:text-neutral-400 group-hover:opacity-100"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </GlassPanel>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <Papers />
      </div>
    </div>
  );
}
