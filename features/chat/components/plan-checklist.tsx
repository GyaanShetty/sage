"use client";

import { CheckCircle2, Circle, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PlanState {
  goal: string;
  steps: { title: string; done: boolean }[];
}

export function PlanChecklist({ plan }: { plan: PlanState }) {
  const doneCount = plan.steps.filter((s) => s.done).length;
  return (
    <div
      className="my-3 rounded-xl border border-border-glass bg-glass p-4 backdrop-blur-xl"
    >
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <ListChecks className="size-4 text-accent" />
        <span className="font-medium text-foreground">{plan.goal}</span>
        <span className="ml-auto text-xs text-subtle">
          {doneCount}/{plan.steps.length}
        </span>
      </div>
      <ul className="mt-3 space-y-1.5">
        {plan.steps.map((step, i) => (
          <li
            key={i}
            className="flex items-center gap-2.5 text-sm"
          >
            {step.done ? (
              <span>
                <CheckCircle2 className="size-4 text-accent" />
              </span>
            ) : (
              <Circle className="size-4 text-subtle" />
            )}
            <span className={cn(step.done ? "text-subtle line-through" : "text-muted")}>
              {step.title}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
