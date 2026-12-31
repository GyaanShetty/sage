import type { Metadata } from "next";
import { Moving } from "@/components/moving";
import { DecisionsView } from "@/features/decisions/decisions-view";

export const metadata: Metadata = {
  title: "Decisions",
  description: "Decisions logged with confidence, and revisited when the date arrives.",
};

export default function DecisionsPage() {
  return <Moving><DecisionsView /></Moving>;
}
