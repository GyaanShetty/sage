import type { Metadata } from "next";
import { UpkeepView } from "@/features/upkeep/upkeep-view";

export const metadata: Metadata = { title: "House" };

export default function HousePage() {
  return <UpkeepView side="house" />;
}
