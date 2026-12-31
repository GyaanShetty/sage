"use client";

import { useState } from "react";
import Link from "next/link";
import { Pane, Row, Empty } from "@/components/pane";
import { PaneForm } from "@/components/pane-form";
import { Progress } from "@/components/instruments";
import { useLive } from "@/lib/live";
import { asArray } from "@/lib/as-array";
import { readJson } from "@/lib/share";

/**
 * The second wall.
 *
 * Page one is the day: what is happening, what is owed, where he is. This is
 * the standing state underneath it — the practice, the money, the machinery
 * — and none of it moved off page one to get here. That was the decision:
 * nothing he already knows where to look for changes position.
 *
 * Same constraint as the first wall. Every pane reads an endpoint that
 * already exists; the density comes from showing what is known, not from
 * fetching more.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

function Go({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="pane-go" href={href}>{children}</Link>;
}

/* ── 42 BUDGET ────────────────────────────────────────────────────────────
   Envelopes against their limits.

   /api/budget has returned `status.lines` since the budget was built and
   nothing has ever displayed them — the dashboard showed one total, which is
   the number least likely to tell you anything, since it is the categories
   that go over. */
interface Line { category: string; limit: number; spent: number; usedPct: number; state?: string }

export function BudgetTile({ n }: { n?: number }) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [totals, setTotals] = useState<{ spent: number; budget: number } | null>(null);

  useLive(
    () => readJson("/api/budget").then((j) => {
      const st = j?.data?.status;
      setLines(asArray<Line>(st?.lines));
      setTotals(st?.totalSpent != null ? { spent: st.totalSpent, budget: st.totalBudget } : null);
    }).catch(() => setLines([])),
    { everyMs: 900_000 },
  );

  const rows = lines ?? [];
  // Nearest to blowing through first: an envelope at 96% is the one that
  // needs a decision, and sorting alphabetically buries it.
  const ranked = [...rows].sort((a, b) => b.usedPct - a.usedPct);

  return (
    <Pane
      n={n}
      title="Budget"
      status={<Go href="/portfolio">{totals ? "THIS MONTH" : "…"}</Go>}
      live={!!totals}
      edit={
        <PaneForm
          endpoint="/api/budget"
          submitLabel="SET"
          extra={{ action: "save" }}
          fields={[
            { name: "category", label: "Envelope", required: true },
            { name: "limit", label: "Limit ₹", type: "number", required: true },
          ]}
        />
      }
    >
      {!lines && <div className="tile-wait">ACQUIRING…</div>}
      {lines?.length === 0 && <Empty reason="No budget set" action="Plan a month" href="/portfolio" />}
      {totals && (
        <Progress
          pct={totals.budget > 0 ? totals.spent / totals.budget : 0}
          left={rupees(totals.spent)}
          right={rupees(totals.budget)}
        />
      )}
      {ranked.slice(0, 6).map((l) => (
        <Row
          key={l.category}
          k={l.category}
          v={`${Math.min(999, l.usedPct)}%`}
          tone={l.usedPct >= 100 ? "down" : l.usedPct >= 85 ? "signal" : undefined}
        />
      ))}
    </Pane>
  );
}

export { pad };
