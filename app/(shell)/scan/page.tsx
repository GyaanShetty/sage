import type { Metadata } from "next";
import { ScanView } from "@/features/scan/scan-view";

export const metadata: Metadata = { title: "Scanner", description: "Photograph a page, straighten it and read its words on this device." };

export default function ScanPage() {
  return <ScanView />;
}
