import type { Metadata } from "next";
import { Moving } from "@/components/moving";
import { ReviewView } from "@/features/review/review-view";

export const metadata: Metadata = {
  title: "Review",
  description: "Flashcards from your reading and notes, back just before you would forget them.",
};

export default function ReviewPage() {
  return <Moving><ReviewView /></Moving>;
}
