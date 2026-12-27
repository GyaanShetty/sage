"use client";

import { PageHead } from "@/components/page";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ResearchView } from "@/features/research/research-view";

/**
 * Read-later intake. Reached two ways:
 * - PWA share target: share any link from another app → lands here with ?url=
 * - Manually: paste a URL and hit INGEST.
 * Either way the page feeds /api/ingest, which chunks + embeds it into Knowledge.
 */
function ReadInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const ingest = async (target: string) => {
    const clean = target.trim();
    if (!/^https?:\/\//i.test(clean)) {
      setState("error");
      setMessage("That doesn't look like a link.");
      return;
    }
    setState("working");
    setMessage("Reading it now");
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: clean }),
      });
      const json = await res.json();
      if (json.ok) {
        setState("done");
        setMessage("Saved to Knowledge. It will turn up in your flashcards too.");
      } else {
        setState("error");
        setMessage(json.error ?? "Ingestion failed.");
      }
    } catch {
      setState("error");
      setMessage("No connection just then. Try again.");
    }
  };

  // Shared-in content: the URL usually arrives in ?url, but some apps put it in ?text.
  useEffect(() => {
    const shared = params.get("url") ?? params.get("text")?.match(/https?:\/\/\S+/)?.[0] ?? "";
    if (shared) {
      setUrl(shared);
      ingest(shared);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="pg rd">
      <PageHead title="Ask across your files" facts={[message || "Drop in slides, papers, photos or sheets, then ask. A saved link goes to Knowledge."]}>
        <input className="fld" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ingest(url)} placeholder="Save a link for later" aria-label="Link to save" inputMode="url" aria-invalid={state === "error"} />
        <button className="act go" onClick={() => ingest(url)} disabled={state === "working" || !url.trim()}>{state === "working" ? <i className="spin-b" /> : null} Save</button>
        {state === "done" && <button className="act" onClick={() => router.push("/knowledge")}>Open Knowledge</button>}
      </PageHead>
      <ResearchView />
    </div>
  );
}

export default function ReadPage() {
  return (
    <Suspense>
      <ReadInner />
    </Suspense>
  );
}
