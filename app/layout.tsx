import type { Metadata } from "next";
import type { Viewport } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { Providers } from "@/components/providers";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";
import "./keycard.css";
import "./terminal.css";
import "./refine.css";
import "./press.css";
import "./field.css";
import "./arc.css";
import "./ease.css";
import { fontVariables } from "./fonts";
import { LOOK_SCRIPT } from "@/lib/look";
import { SUIT_SCRIPT } from "@/lib/suit";
import { EASE_SCRIPT } from "@/lib/ease";
import { EARLY_SCRIPT } from "@/lib/warm";

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · Mission Control`, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: APP_NAME },
  /*
   * The tab icon, the iOS home-screen icon and the vector the manifest
   * prefers, all rendered from the same mark by scripts/make-icons.mjs. The
   * SVG is listed first so a browser that can scale it does, and the 192 is
   * the raster fallback for the ones that cannot.
   */
  icons: {
    icon: [
      { url: "/sage-mark-v5.svg", type: "image/svg+xml" },
      { url: "/icon-192-v5.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-icon-v5.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#070708",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script below sets data-density before React wakes up, which is the
    // whole point of it — so this one element is expected to differ.
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        {/*
          Density, applied before the first paint.
          The preference lives in localStorage, which React cannot read during
          render without the server and client disagreeing — so setting it in
          an effect means one frame of the comfortable layout before it snaps
          to compact. That flash is exactly what a density setting is meant to
          avoid. Inline, synchronous, and silent if storage is unavailable.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              LOOK_SCRIPT + ";" + SUIT_SCRIPT + ";" + EASE_SCRIPT + ";" + EARLY_SCRIPT + ";" +
              // Compact unless explicitly opted out of — the same default as
              // lib/density-pref. If these two ever disagree the page renders
              // one frame at the wrong density and snaps, which is precisely
              // what doing this inline is meant to prevent.
              "try{if(localStorage.getItem('sage-density')!=='comfortable')" +
              "document.documentElement.setAttribute('data-density','compact')}catch(e){}",
          }}
        />
      </head>
      <body className={`${fontVariables} antialiased`}>
        <Providers>{children}</Providers>
        <PwaRegister />
      </body>
    </html>
  );
}
