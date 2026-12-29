import type { Metadata } from "next";
import { NewsView } from "@/features/news/news-view";

export const metadata: Metadata = {
  title: "News",
  description: "Every paper you read, with its pictures.",
};

export default function NewsPage() {
  return <NewsView />;
}
