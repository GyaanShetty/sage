import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import App from "../App";

const PULSE = {
  date: "2026-12-21", total: 2986, advancers: 801, decliners: 2129, unchanged: 56,
  breadth_pct: 26.8, avg_change: -1.0,
  top_gainer: { symbol: "JSWHL", change_pct: 18.66 },
  top_loser: { symbol: "CRAVATEX", change_pct: -15.08 },
};
const MOVERS = {
  date: "2026-12-21", basis: "intraday open-close",
  gainers: [{ symbol: "JSWHL", exchange: "NSE", open: 100, close: 118, volume: 1, change_pct: 18.66 }],
  losers: [{ symbol: "CRAVATEX", exchange: "NSE", open: 100, close: 85, volume: 1, change_pct: -15.08 }],
};
const DIGEST = {
  plan: { goal_text: "retire", horizon: "long", risk: "high", monthly_amount: 25000, constraints: "" },
  profile: "aggressive",
  framework: { equity: 80, debt: 10, gold: 10, equity_sector_cap: 30, label: "Aggressive", basis: "x" },
  market_snapshot: MOVERS,
  sources: [{ n: 1, title: "RBI holds repo rate", url: "http://x/1", source: "Test Wire", published_at: null }],
  digest_md: "## A fitting allocation framework\nAn **Aggressive** model holds about 80% equity.",
  mode: "template", model: null,
  disclaimer: "Research and education, not personalized or SEBI-registered advice.",
};

function routedFetch() {
  return vi.fn((url: string) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, "");
    let body: unknown = {};
    if (path.startsWith("/market/pulse")) body = PULSE;
    else if (path.startsWith("/markets/movers")) body = MOVERS;
    else if (path.startsWith("/digest")) body = DIGEST;
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });
}

afterEach(() => vi.restoreAllMocks());

describe("App — terminal shell", () => {
  it("shows the market overview with breadth", async () => {
    vi.stubGlobal("fetch", routedFetch());
    render(<App />);
    await waitFor(() => expect(screen.getByText("26.8%")).toBeInTheDocument());
    expect(screen.getByText("801")).toBeInTheDocument(); // advancers
  });

  it("builds a digest from the Research Plan tab", async () => {
    vi.stubGlobal("fetch", routedFetch());
    render(<App />);
    fireEvent.click(screen.getByText("Research Plan"));
    fireEvent.click(screen.getByText(/Build my research digest/i));
    await waitFor(() => expect(screen.getByText(/Aggressive framework/i)).toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByText(/RBI holds repo rate/i)).toBeInTheDocument();
  });
});
