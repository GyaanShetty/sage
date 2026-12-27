import Link from "next/link";

const TAU = Math.PI * 2;

/**
 * A ring that is as full as the thing is done, cut into segments so the last
 * few can be counted. Unknown is an empty ring and a dash.
 */
export function Gauge({ label, value, share, href, late, n = 24, className }: {
  label: string; value: string; share: number | null; href: string; late?: boolean; n?: number; className?: string;
}) {
  const r = 40, each = (TAU * r) / n;
  const lit = share === null ? 0 : Math.round(Math.max(0, Math.min(1, share)) * n);
  return (
    <Link href={href} className={`gauge${late ? " late" : ""}${className ? ` ${className}` : ""}`} aria-label={`${label}: ${value}`}>
      <svg viewBox="-50 -50 100 100" aria-hidden>
        <g transform="rotate(-90)">
          <circle r={r} className="gauge-off" strokeDasharray={`${each * 0.62} ${each * 0.38}`} />
          {lit > 0 && <circle r={r} className="gauge-on" strokeDasharray={`${Array.from({ length: lit }, () => `${each * 0.62} ${each * 0.38}`).join(" ")} 0 ${TAU * r}`} />}
        </g>
        <circle r="47" className="gauge-rim" />
      </svg>
      <span className="gauge-t"><b>{value}</b><i>{label}</i></span>
    </Link>
  );
}
