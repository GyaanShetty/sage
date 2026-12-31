import "./page.css";
import "./skeleton.css";

/** The shape of a page before there is anything to put in it. Quiet for the first moment, so a fast page never shows it. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="pg skl" role="status" aria-label="Opening">
      <i className="skl-h" /><i className="skl-s" />
      <div>{Array.from({ length: rows }, (_, i) => <i key={i} className="skl-b" />)}</div>
    </div>
  );
}
/** A few lines on their way inside something already drawn. */
export const Lines = ({ n = 3, label = "Reading" }: { n?: number; label?: string }) => <span className="skl skl-in" role="status" aria-label={label}>{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>;
