import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** One setting: what it is, what it does in a sentence, and the control. */
export function Row({ icon: Icon, name, note, children, wide, short }: {
  icon: LucideIcon; name: string; note?: ReactNode; children?: ReactNode; wide?: ReactNode; short?: boolean;
}) {
  return (
    <div className={`set-row${short ? " short" : ""}`}>
      <Icon aria-hidden />
      <div><h3>{name}</h3>{note && <p>{note}</p>}</div>
      <div className="set-do">{children}</div>
      {wide && <div className="set-wide">{wide}</div>}
    </div>
  );
}

export function Toggle({ on, onClick, name, busy }: { on: boolean; onClick: () => void; name: string; busy?: boolean }) {
  return <button type="button" className="sw" role="switch" aria-checked={on} aria-label={name} disabled={busy} onClick={onClick} />;
}
