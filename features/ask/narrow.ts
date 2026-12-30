/**
 * The panel takes four hundred pixels off the page, and a page only knows how
 * wide the window is. While it is open, each page's own width rules are asked
 * at the width the page really has, so it lays itself out as it would in a
 * smaller window and not squashed into this one.
 *
 * Container queries would say this in CSS, but a container also becomes what
 * every fixed thing inside it is placed against, and the dialogs live in there.
 */
const TAKES = 400, WIDE = 1340;
/** The bars and the rail are not beside the panel, and keep the window's width. */
const SHELL = /\.(?:fb|ib|fl|ak|rail|shellframe|cr)(?=[\s.,:>{-])/;

export const shifted = (media: string, by = TAKES): string => media.replace(/((?:max|min)-width:\s*)(\d+(?:\.\d+)?)px/g, (_, k: string, n: string) => `${k}${Number(n) + by}px`);

export function narrow(): () => void {
  const was = new Map<CSSMediaRule, string>(), seen = new Set<CSSStyleSheet>(), wide = matchMedia(`(min-width: ${WIDE}px)`);
  const walk = (rules: CSSRuleList) => {
    for (const r of rules) {
      if (r instanceof CSSMediaRule) {
        if (!/(?:max|min)-width/.test(r.media.mediaText) || SHELL.test(r.cssText) || was.has(r)) continue;
        was.set(r, r.media.mediaText); r.media.mediaText = shifted(r.media.mediaText);
      } else if (r instanceof CSSLayerBlockRule || r instanceof CSSSupportsRule) walk(r.cssRules);
    }
  };
  // Another origin's sheet can't be read, and a sheet still arriving has no rules yet.
  const all = () => { if (wide.matches) for (const s of document.styleSheets) { if (seen.has(s)) continue; try { walk(s.cssRules); seen.add(s); } catch { /* not ours to read */ } } };
  const back = () => { for (const [r, m] of was) r.media.mediaText = m; was.clear(); seen.clear(); };
  const again = () => { back(); all(); };
  all();
  const more = new MutationObserver(() => { all(); setTimeout(all, 300); });
  more.observe(document.head, { childList: true });
  wide.addEventListener("change", again);
  return () => { more.disconnect(); wide.removeEventListener("change", again); back(); };
}
