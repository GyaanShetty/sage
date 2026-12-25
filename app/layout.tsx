import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono, Orbitron, Newsreader, Mona_Sans, Tiro_Devanagari_Sanskrit } from "next/font/google";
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
import { LOOK_SCRIPT } from "@/lib/look";

const disp = Space_Grotesk({ variable: "--font-disp", subsets: ["latin"], weight: ["300", "400", "500", "600"] });
const mono = JetBrains_Mono({ variable: "--font-mono-f", subsets: ["latin"], weight: ["300", "400", "500"] });
// The wordmark face. Squared-off and geometric — the look the block art was
// reaching for, except it is an actual typeface: it kerns, it scales, it stays
// readable at 11px, and it is self-hosted at build time like the other two.
const brand = Orbitron({ variable: "--font-brand", subsets: ["latin"], weight: ["500", "700", "900"] });
/*
 * The reading face.
 *
 * Newsreader is drawn for news — it holds at the small sizes a dense page
 * needs and has a real italic, which is what lets a standfirst sit under a
 * headline without another weight. Everything that is a sentence is set in
 * this; the sans is for chrome and the mono for figures, which is the division
 * a newspaper has always made.
 */
const serif = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
});

/*
 * The field look's one family. It carries a width axis as well as a weight
 * one, so a headline, a figure and a caption can differ by drawing rather
 * than by reaching for a second typeface.
 */
const mona = Mona_Sans({ variable: "--font-mona", subsets: ["latin"], axes: ["wdth"] });
/* For the verses, and only the verses. */
const deva = Tiro_Devanagari_Sanskrit({ variable: "--font-deva", subsets: ["devanagari"], weight: "400", preload: false });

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
      { url: "/sage-mark-v4.svg", type: "image/svg+xml" },
      { url: "/icon-192-v4.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-icon-v4.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#070708",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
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
              LOOK_SCRIPT + ";" +
              // Compact unless explicitly opted out of — the same default as
              // lib/density-pref. If these two ever disagree the page renders
              // one frame at the wrong density and snaps, which is precisely
              // what doing this inline is meant to prevent.
              "try{if(localStorage.getItem('sage-density')!=='comfortable')" +
              "document.documentElement.setAttribute('data-density','compact')}catch(e){}",
          }}
        />
      </head>
      <body className={`${disp.variable} ${mono.variable} ${brand.variable} ${serif.variable} ${mona.variable} ${deva.variable} antialiased`}>
        <Providers>{children}</Providers>
        <PwaRegister />
      </body>
    </html>
  );
}
