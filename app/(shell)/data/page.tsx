import type { Metadata } from "next";
import { DataView } from "@/features/data/data-view";

export const metadata: Metadata = { title: "Data", description: "Ask a spreadsheet a question. It is worked out on this device." };

export default function DataPage() {
  return <DataView />;
}
