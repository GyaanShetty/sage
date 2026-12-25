/**
 * Which SAGE this is.
 *
 * `terminal` is home: dense, monospaced, everything on one screen. `field` is
 * the roomier redesign, data drawn as pictures. The terminal has been replaced
 * twice and asked for back twice, so it is the default and the other look is
 * the one you have to choose.
 *
 * A cookie rather than localStorage because three readers have to agree
 * before the first paint: the server choosing which dashboard to render, the
 * inline script setting the attribute the stylesheets key on, and React.
 */
export type Look = "field" | "terminal";

export const LOOK_COOKIE = "sage-look";

export const lookFrom = (value: string | null | undefined): Look => (value === "field" ? "field" : "terminal");

export function readLook(cookie: string): Look {
  return lookFrom(cookie.match(/(?:^|;\s*)sage-look=([a-z]+)/)?.[1]);
}

/** The same decision as readLook, small enough to run before anything loads. */
export const LOOK_SCRIPT =
  "try{document.documentElement.setAttribute('data-look',/(?:^|;\\s*)sage-look=field(?:;|$)/.test(document.cookie)?'field':'terminal')}catch(e){}";

/** A reload, because half the shell is chosen on the server. */
export function setLook(look: Look): void {
  document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
