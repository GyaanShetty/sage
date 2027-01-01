import type { Metadata } from "next";
import { LectureView } from "@/features/lecture/lecture-view";

export const metadata: Metadata = { title: "Lectures", description: "Record a lecture and get the words, notes and study cards." };

export default function LecturePage() {
  return <LectureView />;
}
