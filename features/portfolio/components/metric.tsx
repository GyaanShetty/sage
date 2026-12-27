import { cn } from "@/lib/utils";

/** One figure with what it is above and what it means below. */
export function Metric({ k, v, sub, tone }: { k: string; v: string; sub?: string; tone?: "warn" | "up" | "down" }) {
  return (
    <div className={cn("pp-metric", tone)}>
      <span>{k}</span><b>{v}</b>{sub && <i>{sub}</i>}
    </div>
  );
}
