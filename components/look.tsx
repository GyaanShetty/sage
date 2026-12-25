"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { LayoutDashboard, SquareTerminal } from "lucide-react";
import { readLook, setLook, type Look } from "@/lib/look";

const never = () => () => {};

export function useLook(): Look {
  return useSyncExternalStore(never, () => readLook(document.cookie), () => "terminal");
}

/** Mounted in one look and absent in the other — absent rather than hidden,
 *  so the ticker of a shell nobody is looking at does not keep polling. */
export function OnlyLook({ is, children }: { is: Look; children: ReactNode }) {
  return useLook() === is ? <>{children}</> : null;
}

/** The way across, in both bars, naming where it goes. */
export function LookSwitch() {
  const field = useLook() === "field";
  const to = field ? "Terminal look" : "Field look";
  const Icon = field ? SquareTerminal : LayoutDashboard;
  return (
    <button className="look-sw" onClick={() => setLook(field ? "terminal" : "field")} aria-label={to} title={to}>
      <Icon size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}
