import type { Metadata } from "next";
import { SoundView } from "@/features/sound/sound-view";

export const metadata: Metadata = { title: "Sound" };

export default function SoundPage() {
  return <SoundView />;
}
