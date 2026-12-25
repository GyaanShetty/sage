/**
 * Which SAGE this is.
 *
 * `field` is the redesign: graphite, one plain grotesque, data drawn as
 * pictures. `terminal` is the wall of thirty panes, exactly as it was — the
 * last time something replaced it he asked for it back the same day, so this
 * time it never left.
 *
 * A cookie rather than localStorage because three readers have to agree
 * before the first paint: the server choosing which dashboard to render, the
 * inline script setting the attribute the stylesheets key on, and React.
 */
export type Look = "field" | "terminal";

export const LOOK_COOKIE = "sage-look";

export const lookFrom = (value: string | null | undefined): Look => (value === "terminal" ? "terminal" : "field");

export function readLook(cookie: string): Look {
  return lookFrom(cookie.match(/(?:^|;\s*)sage-look=([a-z]+)/)?.[1]);
}

/** The same decision as readLook, small enough to run before anything loads. */
export const LOOK_SCRIPT =
  "try{document.documentElement.setAttribute('data-look',/(?:^|;\\s*)sage-look=terminal/.test(document.cookie)?'terminal':'field')}catch(e){}";

/** A reload, because half the shell is chosen on the server. */
export function setLook(look: Look): void {
  document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=31536000; samesite=lax`;
  window.location.reload();
}
