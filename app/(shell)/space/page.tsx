import type { Metadata } from "next";
import { SpaceView } from "@/features/space/space-view";

export const metadata: Metadata = { title: "Space", description: "Your panels in the air, moved by hand through the camera or placed in the room." };

export default function SpacePage() {
  return <SpaceView />;
}
