import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} · Mission Control`,
    short_name: APP_NAME,
    description: APP_TAGLINE,
    start_url: "/dashboard",
    display: "standalone",
    orientation: "any",
    background_color: "#070708",
    theme_color: "#070708",
    // Held down on the phone's home screen, the icon offers these.
    shortcuts: [
      { name: "Write in today", short_name: "Today", url: "/board?today=1", icons: [{ src: "/icon-192-v5.png", sizes: "192x192" }] },
      { name: "New note", short_name: "Note", url: "/board?new=1", icons: [{ src: "/icon-192-v5.png", sizes: "192x192" }] },
      { name: "Second brain", short_name: "Brain", url: "/board", icons: [{ src: "/icon-192-v5.png", sizes: "192x192" }] },
      { name: "Morning", url: "/morning", icons: [{ src: "/icon-192-v5.png", sizes: "192x192" }] },
    ],
    share_target: {
      action: "/read",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
    /*
     * Pictures only: the drawing in one flat colour would win over them here,
     * and the metal is the logo on a home screen.
     */
    icons: [
      { src: "/icon-192-v5.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512-v5.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-v5.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
