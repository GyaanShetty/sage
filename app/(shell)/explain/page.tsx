import type { Metadata } from "next";
import { FeynmanView } from "@/features/feynman/feynman-view";

export const metadata: Metadata = {
  title: "Explain",
  description: "Say it back in your own words and be marked against the source.",
};

export default function ExplainPage() {
  return <FeynmanView />;
}
