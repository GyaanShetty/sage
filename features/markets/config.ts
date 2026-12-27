/** What the Markets page follows. Kept in the browser, one list per kind. */
export interface MarketConfig { indices: string[]; stocks: string[]; crypto: string[] }

export const DEFAULTS: MarketConfig = {
  // The two local benchmarks, bank Nifty because it moves the index, the three
  // US closes that set the overnight tone, and the dollar and gold because
  // they explain half of what the rest did.
  indices: ["^NSEI", "^BSESN", "^NSEBANK", "^GSPC", "^IXIC", "^DJI", "DX-Y.NYB", "GC=F"],
  stocks: ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "NVDA", "AAPL"],
  crypto: ["bitcoin", "ethereum", "solana", "chainlink"],
};

const KEY = "sage-market-config";

export function readConfig(): Partial<MarketConfig> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<MarketConfig>; } catch { return {}; }
}

export function writeConfig(next: MarketConfig) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: it lasts as long as the page does */ }
}

/** Follow one more symbol, on top of the starting list if nothing was ever changed. */
export function follow(kind: "stocks" | "crypto", symbol: string) {
  const now = { ...DEFAULTS, ...readConfig() };
  if (!now[kind].includes(symbol)) writeConfig({ ...now, [kind]: [...now[kind], symbol] });
}
