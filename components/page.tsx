import { Scramble } from "./scramble";
import "./page.css";

/**
 * The top of a page.
 *
 * The bar already names the page, so the headline says what is true on it: how
 * many are open, what is late, that nothing is due. `facts` are the figures
 * behind that, and the children are what can be done about it.
 */
export function PageHead({ title, facts = [], children }: {
  title: string; facts?: (string | false | null | undefined)[]; children?: React.ReactNode;
}) {
  const said = facts.filter(Boolean) as string[];
  return (
    <header className="pg-head">
      <div className="pg-said">
        <h1><Scramble text={title} /></h1>
        {said.length > 0 && <p>{said.map((f) => <span key={f}>{f}</span>)}</p>}
      </div>
      {children && <div className="pg-acts">{children}</div>}
    </header>
  );
}

/** A titled block. `n` is a count or a unit, set against the far edge. */
export function Box({ title, n, children, className = "" }: { title?: string; n?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`pg-box ${className}`}>
      {title && <div className="pg-box-h"><h2>{title}</h2>{n !== undefined && n !== null && <span>{n}</span>}</div>}
      {children}
    </section>
  );
}
