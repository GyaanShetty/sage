import type { Metadata } from "next";
import { FitnessView } from "@/features/fitness/fitness-view";
import "@/features/dashboard/command.css";

export const metadata: Metadata = { title: "Fitness", description: "Every muscle and how to build it, a training plan and log, stretches, food and diets." };

export default function FitnessPage() {
  return <FitnessView />;
}
