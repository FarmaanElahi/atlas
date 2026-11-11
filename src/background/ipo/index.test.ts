import { afterEach, describe, expect, it, vi } from "vitest";
import { IpoService } from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("IpoService", () => {
  it("posts the scanner request and parses the selected range", async () => {
    const fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [
          {
            s: "NSE:NEW",
            d: [
              "NEW",
              "New Listing Ltd",
              100,
              2,
              1000,
              100000,
              Date.now() / 1000 - 86_400,
              "stock",
              ["common"],
              "NSE",
              Date.now() / 1000 - 86_400,
              66,
              "63 - 67",
              2,
              1000000,
              5000000,
              1000,
              true,
            ],
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetch);

    const snapshot = await new IpoService().scan({ range: 7 });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("scanner.tradingview.com/india/scan"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(snapshot.range).toBe(7);
    expect(snapshot.rows).toHaveLength(1);
  });

  it("rejects an invalid range before fetching", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await expect(new IpoService().scan({ range: 4 })).rejects.toThrow("valid IPO range");
    expect(fetch).not.toHaveBeenCalled();
  });
});
