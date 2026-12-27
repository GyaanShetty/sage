import { Suspense } from "react";
import type { Metadata } from "next";
import { SchoolView } from "@/features/school/school-view";

export const metadata: Metadata = { title: "Market school" };

export default function LearnPage() {
  return <Suspense><SchoolView /></Suspense>;
}
