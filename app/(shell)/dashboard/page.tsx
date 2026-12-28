import type { Metadata } from "next";
import { Suspense } from "react";
import { LifeView } from "@/features/life/life-view";

/**
 * Home: a year of everything on one block, and what to do about it.
 *
 * The console and the wall that used to be here are at /console, whole.
 */
export const metadata: Metadata = {
  title: "Home",
  description: "Your year, and what today needs.",
};

export default function DashboardPage() {
  return <Suspense><LifeView /></Suspense>;
}
