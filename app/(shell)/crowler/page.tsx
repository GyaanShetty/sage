import { Suspense } from "react";
import type { Metadata } from "next";
import { CrowlerView } from "@/features/crowler/crowler-view";

export const metadata: Metadata = { title: "Stock Crowler" };

export default function CrowlerPage() {
  return <Suspense><CrowlerView /></Suspense>;
}
