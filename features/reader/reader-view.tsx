"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpenText, Check, FilePlus2, Trash2 } from "lucide-react";
import { Scenery } from "@/components/kit";
import { Lines } from "@/components/skeleton";
import { toast } from "@/lib/toast";
import { placeOf, type Shelf } from "@/core/reader";
import { agoSaid } from "@/lib/ago";
import { useLive } from "@/lib/live";
import { readJson } from "@/lib/share";
import { addFile, isHere, letGo, tell } from "./file";
import "@/components/page.css";
import "@/components/kit.css";
import "./reader.css";

const BookView = dynamic(() => import("./book-view").then((m) => m.BookView), { ssr: false, loading: () => <div className="rd-wait"><Lines n={6} label="Opening it" /></div> });

export function ReaderView() {
  const id = useSearchParams().get("id");
  return id ? <BookView key={id} id={id} /> : <Library />;
}

function Library() {
  const [books, setBooks] = useState<Shelf[] | null>(null), [bad, setBad] = useState(""), [going, setGoing] = useState<{ name: string; said: string } | null>(null), [over, setOver] = useState(false), [here, setHere] = useState(new Set<string>()), [sure, setSure] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { const j = await readJson("/api/reader").catch(() => null); if (j?.ok) { setBooks(j.data); setBad(""); } else setBad(j?.error ?? "Your books could not be read."); setHere(await isHere()); }, []);
  useLive(load, { everyMs: 300_000, scopes: ["books"] });
  const add = async (files: FileList | File[]) => {
    for (const f of [...files]) {
      setGoing({ name: f.name, said: "Opening it" }); setBad("");
      try { await addFile(f, f.name, (said) => setGoing({ name: f.name, said })); } catch (e) { setBad(`${f.name}: ${(e as Error).message}`); }
      await load();
    }
    setGoing(null);
  };
  const drop = async (b: Shelf) => {
    if (sure !== b.id) return setSure(b.id);
    setSure(""); const r = await tell({ op: "drop", id: b.id });
    if (!r.ok) return setBad(r.error ?? "It was not removed.");
    await letGo(b.id); toast("Removed", `"${b.title}" and its highlights. Notes and cards made from it are still there.`); void load();
  };
  return (
    <div className="k-page rd-lib" data-over={over || undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length && !going) void add(e.dataTransfer.files); }}>
      <Scenery plate="office"><div><h1 className="k-h1">Reader</h1><p className="k-sub">Open a textbook or a paper. Mark a passage and turn it into a note or a study card.</p></div></Scenery>
      <section className="k-card rd-add">
        <button className="act go" disabled={!!going} onClick={() => pick.current?.click()}><FilePlus2 aria-hidden /> Add a PDF</button>
        <p className="k-note" role="status">{going ? `${going.name}. ${going.said}.` : "Or drop one anywhere on this page. Up to 50 MB each."}</p>
        <input ref={pick} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { if (e.target.files?.length) void add([...e.target.files]); e.target.value = ""; }} />
        {bad && <p className="k-err" role="alert">{bad}</p>}
      </section>
      {!books ? !bad && <section className="k-card"><Lines n={4} label="Your books" /></section> : books.length > 0 && (
        <ul className="k-card rd-list">{books.map((b) => (
          <li key={b.id}>
            <Link href={placeOf(b.id)}><BookOpenText aria-hidden /><span><b>{b.title}</b><small>{[`Page ${b.page} of ${b.pages}`, b.marks ? `${b.marks} highlight${b.marks === 1 ? "" : "s"}` : "", `read ${agoSaid(b.read)}`].filter(Boolean).join(", ")}</small></span></Link>
            {here.has(b.id) && <small className="rd-here"><Check aria-hidden /> On this device</small>}
            <button className="act" onClick={() => void drop(b)} onBlur={() => setSure("")} aria-label={sure === b.id ? `Really remove ${b.title}?` : `Remove ${b.title}`}><Trash2 aria-hidden /> {sure === b.id && "Remove it?"}</button>
          </li>))}</ul>
      )}
    </div>
  );
}
