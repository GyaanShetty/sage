import type { Metadata } from "next";
import { UpkeepView } from "@/features/upkeep/upkeep-view";

export const metadata: Metadata = { title: "People" };

export default function PeoplePage() {
  return <UpkeepView side="people" />;
}
