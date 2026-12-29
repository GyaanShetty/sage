/**
 * The colour of the light.
 *
 * One accent, for what is live, chosen or listening. Everything else stays
 * grey and red stays for what is late or broken, so the accent can change
 * without anything changing its meaning. Red is not offered for that reason.
 */
export const SUITS = [
  { id: "ice", name: "Ice", arc: "127 220 255" },
  { id: "gold", name: "Gold", arc: "255 196 92" },
  { id: "mint", name: "Mint", arc: "124 240 190" },
  { id: "bone", name: "Bone", arc: "236 236 230" },
] as const;

export type Suit = (typeof SUITS)[number]["id"];
export const SUIT_KEY = "sage-suit";
export const SUIT_EVENT = "sage:suit";

export const suitFrom = (v: string | null | undefined): Suit => SUITS.find((s) => s.id === v)?.id ?? "ice";

/** Runs before the first paint, so the page never flashes the wrong colour. */
export const SUIT_SCRIPT =
  `try{var s=localStorage.getItem('${SUIT_KEY}');if(/^(${SUITS.map((s) => s.id).join("|")})$/.test(s))document.documentElement.setAttribute('data-suit',s)}catch(e){}`;

export function readSuit(): Suit {
  const el = document.documentElement;
  // Nobody has chosen: each look has its own.
  return suitFrom(el.getAttribute("data-suit") ?? (el.getAttribute("data-look") === "field" ? "gold" : null));
}

export function wearSuit(suit: Suit): void {
  document.documentElement.setAttribute("data-suit", suit);
  try { localStorage.setItem(SUIT_KEY, suit); } catch { /* this visit only */ }
  window.dispatchEvent(new Event(SUIT_EVENT));
}

export function nextSuit(): Suit {
  const i = SUITS.findIndex((s) => s.id === readSuit());
  const to = SUITS[(i + 1) % SUITS.length].id;
  wearSuit(to);
  return to;
}

/** "127 220 255", for a canvas that has to build its own rgba. */
export function arcColour(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--arc-rgb").trim();
  return v || SUITS[0].arc;
}
