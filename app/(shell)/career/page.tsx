import type { Metadata } from "next";
import { Moving } from "@/components/moving";
import { CareerView } from "@/features/career/career-view";

export const metadata: Metadata = {
  title: "Career",
  description: "Applications, stages, deadlines and the opportunities found in your inbox.",
};

export default function CareerPage() {
  return <Moving><CareerView /></Moving>;
}
