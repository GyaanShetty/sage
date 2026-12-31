"use client";

import type { FillField, Values } from "@/core/fill";

const pad = (n: number) => String(n).padStart(2, "0");
/** A moment as this device's clock shows it, which is what the picker speaks. */
const local = (v: unknown): string => {
  if (typeof v !== "string" || !v) return "";
  if (v.length === 10) return `${v}T09:00`;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** One field of any form in the list, with its label always in sight. */
export function Field({ f, v, set, wrong }: { f: FillField; v: Values[string] | undefined; set: (v: Values[string] | undefined) => void; wrong?: boolean }) {
  const said = { "aria-required": f.need || undefined, "aria-invalid": wrong || undefined } as const, text = v === undefined ? "" : String(v);
  if (f.type === "yes") return <label className="ad-yes"><input type="checkbox" checked={v === true} onChange={(e) => set(e.target.checked || undefined)} />{f.label}</label>;
  return (
    <label className={`ad-f${f.type === "long" ? " wide" : ""}${wrong ? " wrong" : ""}`}>
      <span>{f.label}{wrong && <i aria-hidden>, needed</i>}</span>
      {f.type === "pick" ? <select className="fld" {...said} value={text} onChange={(e) => set(e.target.value || undefined)}><option value="">Not said</option>{f.options?.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        : f.type === "long" ? <textarea className="fld" rows={3} {...said} value={text} placeholder={f.hint} onChange={(e) => set(e.target.value || undefined)} />
          : f.type === "when" ? <input className="fld" type="datetime-local" {...said} value={local(v)} onChange={(e) => { const d = new Date(e.target.value); set(e.target.value && !Number.isNaN(d.getTime()) ? d.toISOString() : undefined); }} />
            : f.type === "date" ? <input className="fld" type="date" {...said} value={text} onChange={(e) => set(e.target.value || undefined)} />
              : <input className="fld" {...said} inputMode={f.type === "money" || f.type === "number" ? "decimal" : undefined} value={text} placeholder={f.hint} onChange={(e) => set(e.target.value || undefined)} />}
    </label>
  );
}
