/**
 * What a page has to lay itself out in, when that isn't the window.
 *
 * Two things change it. The panel takes four hundred pixels off the side, and
 * bigger text makes every pixel count for less. A page only knows how wide the
 * window is, so each page's own width rules are asked at the width it really
 * has, and it lays itself out as it would in a smaller window and not squashed
 * into this one.
 *
 * Container queries would say this in CSS, but a container also becomes what
 * every fixed thing inside it is placed against, and the dialogs live in there.
 */
const TAKES = 400, WIDE = 1340;
/** The bars and the rail are not beside the panel, and keep the window's width. */
const SHELL = /\.(?:fb|ib|fl|ak|ad|rail|shellframe|cr)(?=[\s.,:>{-])/;

export const shifted = (media: string, by = TAKES, grow = 1): string => media.replace(/((?:max|min)-width:\s*)(\d+(?:\.\d+)?)px/g, (_, k: string, n: string) => `${k}${Math.round((Number(n) * grow + by) * 100) / 100}px`);

const was = new Map<CSSMediaRule, string>(), seen = new Set<CSSStyleSheet>();
let docked = false, grow = 1, watching: { stop: () => void } | null = null;
const walk = (rules: CSSRuleList, by: number) => {
  for (const r of rules) {
    if (r instanceof CSSMediaRule) {
      if (!/(?:max|min)-width/.test(r.media.mediaText) || SHELL.test(r.cssText) || was.has(r)) continue;
      was.set(r, r.media.mediaText); r.media.mediaText = shifted(r.media.mediaText, by, grow);
    } else if (r instanceof CSSLayerBlockRule || r instanceof CSSSupportsRule) walk(r.cssRules, by);
  }
};
const all = () => {
  const by = docked && matchMedia(`(min-width: ${WIDE}px)`).matches ? TAKES : 0;
  if (!by && grow === 1) return;
  // Another origin's sheet can't be read, and a sheet still arriving has no rules yet.
  for (const s of document.styleSheets) { if (seen.has(s)) continue; try { walk(s.cssRules, by); seen.add(s); } catch { /* not ours to read */ } }
};
function again() {
  for (const [r, m] of was) r.media.mediaText = m;
  was.clear(); seen.clear(); all();
  if ((docked || grow !== 1) && !watching) {
    const wide = matchMedia(`(min-width: ${WIDE}px)`), more = new MutationObserver(() => { all(); setTimeout(all, 300); });
    more.observe(document.head, { childList: true }); wide.addEventListener("change", again);
    watching = { stop: () => { more.disconnect(); wide.removeEventListener("change", again); } };
  } else if (!docked && grow === 1) { watching?.stop(); watching = null; }
}

/** The panel is beside the page until the function this gives back is called. */
export function narrow(): () => void { docked = true; again(); return () => { docked = false; again(); }; }
/** The page is drawn this many times its size. */
export function enlarge(by: number): void { if (by !== grow) { grow = by; again(); } }
