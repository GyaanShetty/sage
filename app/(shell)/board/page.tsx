import type { Metadata } from "next";
import { listDrawn } from "@/core/board/store";
import { fitRoom, readBrain } from "@/core/brain/store";
import { BrainView } from "@/features/brain/brain-view";

export const metadata: Metadata = {
  title: "Brain",
  description: "Every note, day and board, and what joins them.",
};
export const dynamic = "force-dynamic";

export default async function BrainPage() {
  const [all, boards] = await Promise.all([readBrain().then((a) => fitRoom(a, 900_000)).catch(() => null), listDrawn()]);
  return <BrainView initial={all} boards={boards} />;
}
