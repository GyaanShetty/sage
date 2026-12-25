// Side panel: given a ticker (typed here, or auto-detected from a supported
// page), ask the LOCAL core what it is, how it fits the portfolio, its latest
// price and recent news, and what to learn. No page data is read here and no
// orders are ever touched. Works both as a Chrome side panel and as a plain
// local page (chrome.* is used only when present).
const CORE = "http://127.0.0.1:8787";
const statusEl = document.getElementById("status");
const contentEl = document.getElementById("content");
const searchEl = document.getElementById("search");
const hitsEl = document.getElementById("hits");

const hasChrome =
  typeof chrome !== "undefined" && chrome.runtime && !!chrome.runtime.id;

// Escape anything we interpolate into innerHTML (defense-in-depth; the core is
// local and the symbol is already character-restricted, but never trust a
// string blindly).
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function money(n) {
  if (n == null || isNaN(n)) return "";
  return "\u20B9" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

async function renderContext(symbol) {
  if (!symbol) return;
  statusEl.innerHTML = `Loading <span class="sym">${esc(symbol)}</span>\u2026`;
  contentEl.innerHTML = "";
  try {
    const r = await fetch(`${CORE}/ticker/${encodeURIComponent(symbol)}/context`);
    if (!r.ok) throw new Error(r.status);
    const ctx = await r.json();

    const price = ctx.price
      ? `<span class="muted">${money(ctx.price.close)} \u00B7 ${esc(ctx.price.date)}</span>`
      : "";
    const held = ctx.held ? `<span class="badge">HELD</span>` : "";
    statusEl.innerHTML = `<span class="sym">${esc(ctx.symbol)}</span> ${price} ${held}`;

    const news = (ctx.news || []).length
      ? `<div class="card"><div class="label">Recent news</div>${ctx.news.map((n) =>
          `<div class="news-item"><a href="${esc(n.url)}" target="_blank" rel="noreferrer">${esc(n.title)}</a>`
          + `<div class="muted">${esc(n.source || "")}</div></div>`).join("")}</div>`
      : "";

    const learn = (ctx.learn || []).length
      ? `<div class="card"><div class="label">What to learn here</div>${ctx.learn.map((c) =>
          `\u2022 ${esc(c.title)}`).join("<br>")}</div>`
      : "";

    contentEl.innerHTML = `
      <div class="card"><div class="label">What this is</div><div>${esc(ctx.what_this_is)}</div></div>
      <div class="card"><div class="label">How it fits your portfolio</div><div>${esc(ctx.fit)}</div></div>
      ${news}
      ${learn}`;
  } catch (e) {
    contentEl.innerHTML =
      `<div class="card muted">Couldn't reach the local core on :8787. ` +
      `Start it with <code>python -m app.main</code>. (${esc(String(e))})</div>`;
  }
}

async function searchTickers(q) {
  const r = await fetch(`${CORE}/tickers/search?q=${encodeURIComponent(q)}&limit=8`);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

// --- Search box: works anywhere, independent of the current page ---
let searchTimer;
searchEl.addEventListener("input", () => {
  clearTimeout(searchTimer);
  const q = searchEl.value.trim();
  if (!q) { hitsEl.innerHTML = ""; return; }
  searchTimer = setTimeout(async () => {
    try {
      const hits = await searchTickers(q);
      hitsEl.innerHTML = hits.map((h) =>
        `<li data-sym="${esc(h.symbol)}"><span class="sym2">${esc(h.symbol)}</span>`
        + `<span class="muted">${money(h.close)}</span></li>`).join("");
    } catch { hitsEl.innerHTML = ""; }
  }, 180);
});

hitsEl.addEventListener("click", (e) => {
  const li = e.target.closest("li");
  if (!li) return;
  const sym = li.getAttribute("data-sym");
  searchEl.value = sym;
  hitsEl.innerHTML = "";
  renderContext(sym);
});

// --- Auto-detect ticker from a supported page (extension context only) ---
if (hasChrome) {
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "MM_TICKER_UPDATE" && msg.symbol) renderContext(msg.symbol);
  });
  chrome.runtime.sendMessage({ type: "MM_GET_TICKER" }, (resp) => {
    if (resp && resp.symbol) renderContext(resp.symbol);
  });
}
