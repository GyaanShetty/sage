import type { Metadata } from "next";
import { SitrepView } from "@/features/sitrep/sitrep-view";

export const metadata: Metadata = {
  title: "Sitrep",
  description: "The situation, summarised: what changed and what needs you.",
};

export default function SitrepPage() {
  return <SitrepView />;
}
