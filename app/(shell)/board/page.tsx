import type { Metadata } from "next";
import { listDrawn } from "@/core/board/store";
import { BoardIndex } from "@/features/board/board-index";

export const metadata: Metadata = {
  title: "Boards",
  description: "Infinite canvas — draw, note, attach files and connect ideas.",
};
export const dynamic = "force-dynamic";

export default async function BoardsPage() {
  return <BoardIndex initial={await listDrawn()} />;
}
