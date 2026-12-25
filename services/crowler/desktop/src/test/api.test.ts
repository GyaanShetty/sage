import { describe, it, expect, vi, afterEach } from "vitest";
import { api } from "../api";

afterEach(() => vi.restoreAllMocks());

describe("api.digest", () => {
  it("POSTs the plan to /digest and returns the parsed digest", async () => {
    const payload = {
      profile: "balanced",
      mode: "template",
      digest_md: "## A fitting allocation framework\nReasons.",
      framework: { equity: 60, debt: 30, gold: 10, equity_sector_cap: 25, label: "Balanced", basis: "x" },
      sources: [],
      market_snapshot: { date: null, basis: "", gainers: [], losers: [] },
      disclaimer: "d",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    });
    vi.stubGlobal("fetch", fetchMock);

    const req = {
      goal_text: "retire", horizon: "medium", risk: "medium",
      monthly_amount: 25000, constraints: "",
    };
    const out = await api.digest(req);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/digest$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(req);
    expect(out.profile).toBe("balanced");
    expect(out.framework.equity).toBe(60);
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(
      api.digest({ goal_text: "", horizon: "medium", risk: "medium", monthly_amount: null, constraints: "" })
    ).rejects.toThrow(/500/);
  });
});
