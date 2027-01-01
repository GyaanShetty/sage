import { Suspense } from "react";
import type { Metadata } from "next";
import { IdeasView } from "@/features/ideas/ideas-view";

export const metadata: Metadata = { title: "Learning", description: "Mental models and concepts from psychology, business, money, fitness and more, with examples, drawings and practice." };

export default function IdeasPage() {
  return <Suspense><IdeasView /></Suspense>;
}
