/**
 * What each page asks for first.
 *
 * Read twice: by a script in the head, so a page's questions are on their way
 * before its code has arrived, and when a link is pointed at. Only what comes
 * out of SAGE's own database belongs here. Something that spends another
 * service's quota waits until the page is really open.
 */
export const WARM: Record<string, readonly string[]> = {
  "/dashboard": ["/api/life", "/api/health?days=30", "/api/health/gym", "/api/habits", "/api/home/yours", "/api/crowler?limit=12"],
  "/budget": ["/api/budget", "/api/expenses", "/api/budget/analytics", "/api/money"],
  "/portfolio": ["/api/portfolio"],
  "/assets": ["/api/assets"],
  "/products": ["/api/products"],
  "/health": ["/api/health?days=30", "/api/health/gym"],
  "/fitness": ["/api/health/gym", "/api/fitness"],
  "/habits": ["/api/habits"],
  "/sound": ["/api/sound"],
  "/people": ["/api/upkeep?side=people"],
  "/house": ["/api/upkeep?side=house"],
  "/study": ["/api/study?days=120"],
  "/exam": ["/api/exam"],
  "/career": ["/api/career"],
  "/decisions": ["/api/decisions"],
  "/education": ["/api/skills"],
  "/explain": ["/api/feynman"],
  "/review": ["/api/review"],
  "/sitrep": ["/api/sitrep/live"],
  "/pulse": ["/api/pulse"],
  "/crowler": ["/api/crowler"],
  "/console": ["/api/ontology"],
};

/** Letters, keys and voices are read when they are wanted and not left lying on the device. */
const NEVER = /^\/api\/(auth|keys|mail|gmail|outlook|voice|bridge|integrations|webhook|chat|thread|reminders|ops|vitals|trash|cron|beat|version|files|search|push\/subscribe)/;
export const keepable = (url: string): boolean => url.startsWith("/api/") && !NEVER.test(url);

/** Still worth showing tomorrow, and untouched by anything saved here. The rest is about today. */
const ANY_DAY = /^\/api\/(news|feeds|hot|markets?|crowler|company|stocks|pictures|leetcode|weather|sky|atlas|geocode|github|youtube|fx|papers)(\/|\?|$)/;
export const dated = (url: string): boolean => !ANY_DAY.test(url);

/** Small, and run before anything else on the page. */
export const EARLY_SCRIPT = `(function(){try{var u=${JSON.stringify(WARM)}[location.pathname];if(!u)return;var e=window.__early={};u.forEach(function(x){e[x]=fetch(x,{cache:"no-store"}).then(function(r){return r.json()});e[x].catch(function(){})})}catch(_){}})()`;
