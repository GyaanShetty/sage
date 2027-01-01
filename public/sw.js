/* SAGE service worker: push, and pages that open without a connection. */
const CACHE = "sage-v6", PAGES = "sage-pages", STATIC = "sage-static", LIBS = "sage-libs";
const MINE = [CACHE, PAGES, STATIC, LIBS];
const ICONS = ["/icon-192-v5.png", "/icon-512-v5.png", "/icon-mark-v5.webp"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ICONS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Only the caches this file used to make. The Python, listening and reading
  // models keep their own, and throwing those away means a long download.
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => /^sage-v\d+$/.test(k) && !MINE.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// --- Web Push -------------------------------------------------------------
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: "SAGE", body: e.data ? e.data.text() : "" };
  }
  const title = data.title || "SAGE";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag || "sage",
      icon: "/icon-192-v5.png",
      badge: "/icon-192-v5.png",
      data: { url: data.url || "/dashboard" },
      vibrate: [40, 30, 40],
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/dashboard";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.focus();
          if ("navigate" in c) c.navigate(url).catch(() => {});
          return;
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// --- Without a connection --------------------------------------------------

/** What is shown for a page this device has never had. */
async function none() {
  const c = await caches.open(PAGES), had = (await c.keys()).map((r) => new URL(r.url).pathname).filter((p) => /^\/[a-z]+$/.test(p));
  const name = (p) => ({ "/dashboard": "Home", "/board": "Brain", "/workspace": "Tasks", "/scan": "Scanner", "/lecture": "Lectures" })[p] || p[1].toUpperCase() + p.slice(2);
  const links = had.map((p) => `<a href="${p}">${name(p)}</a>`).join("");
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;background:#101010;color:#f2f2f0;font:300 16px/1.5 system-ui}h1{margin:0;font-weight:300;font-size:28px}p{margin:0;color:#b4b4b0}div{display:flex;flex-wrap:wrap;gap:8px}a{color:inherit;padding:10px 16px;border:1px solid #3a3a3a;border-radius:20px;text-decoration:none}</style><h1>No connection</h1><p>${had.length ? "This page needs one. These are on this device:" : "Nothing is kept on this device yet. Open SAGE once with a connection."}</p><div>${links}</div></html>`, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}
async function trim(name, most) { const c = await caches.open(name), k = await c.keys(); for (const r of k.slice(0, Math.max(0, k.length - most))) await c.delete(r); }

async function page(e) {
  const path = new URL(e.request.url).pathname, c = await caches.open(PAGES);
  const asked = fetch(e.request).then((res) => {
    // A session that ran out answers with the login page, which is not this page.
    const html = res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html");
    if (html && !path.startsWith("/login")) { const copy = res.clone(); e.waitUntil(c.put(path, copy).then(() => trim(PAGES, 40)).catch(() => {})); }
    return res;
  });
  const had = await c.match(path);
  if (!had) return asked.catch(none);
  // With a line that carries nothing, the page that is here comes after a few seconds.
  return Promise.race([asked.catch(() => had), new Promise((ok) => setTimeout(() => ok(had), 10000))]);
}
/** A file whose name changes whenever it does is never asked for twice. */
async function once(request, name) {
  const c = await caches.open(name), had = await c.match(request);
  if (had) return had;
  const res = await fetch(request);
  if (res.ok && res.type !== "opaque") c.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Libraries at a fixed version, for what is worked out on the device. Asked
  // for with CORS whoever wants them, so a failed one can't be kept by mistake.
  if (url.origin === "https://cdn.jsdelivr.net" && /^\/npm\/(@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+[\w.-]*\//.test(url.pathname)) { e.respondWith(once(new Request(url.href, { mode: "cors", credentials: "omit" }), LIBS)); return; }

  /**
   * Otherwise only our own origin.
   *
   * This used to intercept every GET, third-party included, and answered a
   * failed one with the dashboard's HTML. So a Spotify album image that failed
   * to load was served our page instead, and the browser then parsed that HTML
   * with i.scdn.co as its base and went asking Spotify for our fonts.
   */
  if (url.origin !== self.location.origin) return;

  // Never here: the page keeps those itself, and says when they are old.
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") { e.respondWith(page(e)); return; }
  if (url.pathname.startsWith("/_next/static/")) { e.respondWith(once(request, STATIC)); return; }
  // One page's data for another. Failing, the app opens the page itself, and that is above.
  if (request.headers.get("rsc") || url.searchParams.has("_rsc")) return;
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.status === 200 && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)).then(() => trim(CACHE, 200)).catch(() => {})); }
        return res;
      })
      .catch(() => caches.match(request).then((r) => r || Response.error())),
  );
});
