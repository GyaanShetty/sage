import localFont from "next/font/local";

/**
 * The typefaces, kept here rather than fetched.
 *
 * They used to come from Google while the app was being built, so a build
 * failed whenever that download did: two CI runs and one deploy, none of them
 * about anything in the change. All of them are under the Open Font License
 * (OFL.txt), as packaged by Fontsource.
 *
 * Each comes in two files. The first is the everyday alphabet and is fetched
 * with the page. The second holds the accents and ₹, and the browser only asks
 * for it when a page uses one. globals.css puts the pair back together as
 * --font-disp and the rest, on <body>, where these variables exist.
 */

const disp = localFont({ variable: "--ff-disp", src: "./space-grotesk-latin-wght-normal.woff2", weight: "300 700", adjustFontFallback: false });
const dispX = localFont({ variable: "--ff-disp-x", src: "./space-grotesk-latin-ext-wght-normal.woff2", weight: "300 700", preload: false });

const mono = localFont({ variable: "--ff-mono", src: "./jetbrains-mono-latin-wght-normal.woff2", weight: "100 800", adjustFontFallback: false });
const monoX = localFont({ variable: "--ff-mono-x", src: "./jetbrains-mono-latin-ext-wght-normal.woff2", weight: "100 800", preload: false, adjustFontFallback: false });

/** The wordmark face. Squared-off and geometric, and still readable at 11px. */
const brand = localFont({ variable: "--ff-brand", src: "./orbitron-latin-wght-normal.woff2", weight: "400 900" });

/*
 * The reading face. Drawn for news, with a real italic: everything that is a
 * sentence is set in it. The sans is for chrome and the mono for figures.
 */
const serif = localFont({
  variable: "--ff-serif", preload: false, adjustFontFallback: false,
  src: [
    { path: "./newsreader-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./newsreader-latin-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
});
const serifX = localFont({
  variable: "--ff-serif-x", preload: false,
  src: [
    { path: "./newsreader-latin-ext-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./newsreader-latin-ext-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
});

/*
 * The field look's one family. It has a width axis as well as a weight one, so
 * a headline, a figure and a caption can differ by drawing.
 */
const mona = localFont({ variable: "--ff-mona", src: "./mona-sans-latin-wdth-normal.woff2", weight: "200 900", declarations: [{ prop: "font-stretch", value: "75% 125%" }], preload: false, adjustFontFallback: false });
const monaX = localFont({ variable: "--ff-mona-x", src: "./mona-sans-latin-ext-wdth-normal.woff2", weight: "200 900", declarations: [{ prop: "font-stretch", value: "75% 125%" }], preload: false });

/* For the verses, and only the verses. */
const deva = localFont({ variable: "--font-deva", src: "./tiro-devanagari-sanskrit-devanagari-400-normal.woff2", weight: "400", preload: false, adjustFontFallback: false });

export const fontVariables = [disp, dispX, mono, monoX, brand, serif, serifX, mona, monaX, deva].map((f) => f.variable).join(" ");
