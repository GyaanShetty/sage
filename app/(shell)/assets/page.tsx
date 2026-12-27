import { Suspense } from "react";
import type { Metadata } from "next";
import { AssetsView } from "@/features/assets/assets-view";

export const metadata: Metadata = { title: "Assets" };

export default function AssetsPage() {
  return <Suspense><AssetsView /></Suspense>;
}
