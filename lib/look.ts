/**
 * Which SAGE this is.
 *
 * `field` is home: charcoal, rounded, photographs behind the numbers. The
 * `terminal` is the dense monospaced one, everything on one screen. It has been
 * replaced twice and asked for back twice, so it stays one press away.
 *
 * A cookie rather than localStorage because three readers have to agree
 * before the first paint: the server choosing which dashboard to render, the
 * inline script setting the attribute the stylesheets key on, and React.
 *
 * The name changed when the default did. Under the old one, anybody who had
 * ever pressed the switch would have stayed where they were and never seen it.
 */
export type Look = "field" | "terminal";

export const LOOK_COOKIE = "sage-ui";

export const lookFrom = (value: string | null | undefined): Look => (value === "terminal" ? "terminal" : "field");

export function readLook(cookie: string): Look {
  return lookFrom(cookie.match(/(?:^|;\s*)sage-ui=([a-z]+)/)?.[1]);
}

/** The same decision as readLook, small enough to run before anything loads. */
export const LOOK_SCRIPT =
  "try{document.documentElement.setAttribute('data-look',/(?:^|;\\s*)sage-ui=terminal(?:;|$)/.test(document.cookie)?'terminal':'field')}catch(e){}";

/** A reload, because half the shell is chosen on the server. */
export function setLook(look: Look): void {
  document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
