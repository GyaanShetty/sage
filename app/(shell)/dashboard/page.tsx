import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeView } from "@/features/day/home-view";

/**
 * Home: the day under the sky it has now, your body, the papers and the
 * market, and then a year of everything on one block.
 *
 * The console and the wall that used to be here are at /console, whole.
 */
export const metadata: Metadata = {
  title: "Home",
  description: "Your day, your year, and what today needs.",
};

export default function DashboardPage() {
  return <Suspense><HomeView /></Suspense>;
}
