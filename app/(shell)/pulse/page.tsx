import type { Metadata } from "next";
import { PulseView } from "@/features/pulse/pulse-view";

export const metadata: Metadata = {
  title: "Pulse",
  description: "What is running, what has stopped, and how to start it again.",
};
export const dynamic = "force-dynamic";

export default function PulsePage() {
  return <PulseView />;
}
