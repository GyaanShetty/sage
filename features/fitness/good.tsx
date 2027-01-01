import { EXTRAS, MYTHS, RULES, SOURCES, STOP, type Source } from "@/core/fitness/good";

export const From = ({ id, of = SOURCES }: { id: string; of?: Source[] }) => { const i = of.findIndex((s) => s.id === id) + 1; return <a className="ft-ref" href={`#src-${id}`} aria-label={`Source ${i}`}>{i}</a>; };
/** Where it comes from, numbered as it is pointed at. */
export const Sources = ({ of, also }: { of: Source[]; also: string }) => (
  <section><header className="k-h"><h2>Where this comes from</h2></header>
    <ol className="ft-src">{of.map((s) => <li key={s.id} id={`src-${s.id}`}><a href={`https://doi.org/${s.doi}`} target="_blank" rel="noreferrer">{s.what}</a><span>{s.who}</span></li>)}</ol>
    <p className="k-note">Found through PubMed. What has no number beside it is ordinary coaching advice. {also}</p></section>
);

/** What works, in order, with where each comes from. */
export function Good() {
  return (
    <div className="ft-good">
      <section><header className="k-h"><h2>What works, in the order it matters</h2></header>
        <ol className="ft-rules">{RULES.map((r) => <li key={r.title}><h3>{r.title}</h3><p>{r.text}{r.from?.map((f) => <From key={f} id={f} />)}</p></li>)}</ol></section>
      <div className="ft-three">
        <section><header className="k-h"><h2>Supplements</h2></header><ul className="ft-extras">{EXTRAS.map((e) => <li key={e.name} data-v={e.verdict}><span><b>{e.name}</b><em>{e.verdict}</em></span><p>{e.text}{e.from && <From id={e.from} />}</p></li>)}</ul></section>
        <section><header className="k-h"><h2>Not true</h2></header><ul className="ft-myths">{MYTHS.map(([a, b]) => <li key={a}><b>{a}</b><p>{b}</p></li>)}</ul></section>
        <section><header className="k-h"><h2>Stop, and get it seen to</h2></header><ul className="ft-stop">{STOP.map((s) => <li key={s}>{s}</li>)}</ul><p className="k-note">Chest pain or fainting is an emergency. In India, call 112.</p></section>
      </div>
      <Sources of={SOURCES} also="None of this is medical advice." />
    </div>
  );
}
