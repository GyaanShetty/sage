import type { Metadata } from "next";
import { CodeLab } from "@/features/coding/code-lab";

export const metadata: Metadata = {
  title: "Code",
  description: "Code, run and explained inside SAGE.",
};
export const dynamic = "force-dynamic";

export default async function CodePage({ searchParams }: { searchParams: Promise<{ slug?: string; v?: string }> }) {
  const { slug, v } = await searchParams;
  return <CodeLab view={v === "path" || v === "scratch" ? v : "solve"} {...(slug ? { slug } : {})} />;
}
