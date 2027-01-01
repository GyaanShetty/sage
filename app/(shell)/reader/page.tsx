import { Suspense } from "react";
import type { Metadata } from "next";
import { ReaderView } from "@/features/reader/reader-view";

export const metadata: Metadata = { title: "Reader", description: "Open a PDF, mark it, and turn passages into notes and study cards." };

export default function ReaderPage() {
  return <Suspense><ReaderView /></Suspense>;
}
