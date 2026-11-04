import { afterEach, describe, expect, it, vi } from "vitest";
import { HALAL_ROWS_CACHE_KEY, HALAL_ROWS_CACHE_VERSION } from "@atlas/core/lib/halal/protocol";
import { HalalService } from "./index";

interface Row {
  ticker: string;
  companyName: string;
  status: boolean | null;
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function htmlResponse(body: string): Response {
  return {
    ok: true,
    status: 200,
    text: async () => body,
  } as Response;
}

function memoryStorage(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get: vi.fn(async (key: string) => ({ [key]: values.get(key) })),
    set: vi.fn(async (next: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(next)) values.set(key, value);
    }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("HalalService", () => {
  it("maps screener rows and marks missing symbols unverified", async () => {
    const rows: Row[] = [
      { ticker: "TCS", companyName: "Tata Consultancy", status: true },
      { ticker: "INFY", companyName: "Infosys", status: null },
      { ticker: "RELIANCE", companyName: "Reliance", status: false },
    ];
    const fetch = vi.fn().mockResolvedValueOnce(jsonResponse(rows));
    vi.stubGlobal("fetch", fetch);

    const results = await new HalalService().check({
      symbols: ["nse:tcs", "INFY", "RELIANCE", "MISSING"],
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(results).toEqual([
      expect.objectContaining({
        symbol: "TCS",
        name: "Tata Consultancy",
        status: "halal",
        verified: true,
        agency: "Zamzam Capital",
      }),
      expect.objectContaining({
        symbol: "INFY",
        status: "unverified",
        verified: false,
        agency: null,
        reason: "No definitive Shariah status was found for this symbol.",
      }),
      expect.objectContaining({ symbol: "RELIANCE", status: "non-halal", verified: true }),
      expect.objectContaining({
        symbol: "MISSING",
        status: "unverified",
        verified: false,
        agency: null,
        reason: "No Shariah status found in Zamzam Capital's database.",
      }),
    ]);
  });

  it("reads cached rows from extension storage without fetching", async () => {
    const storage = memoryStorage({
      [HALAL_ROWS_CACHE_KEY]: {
        version: HALAL_ROWS_CACHE_VERSION,
        fetchedAt: Date.now(),
        rows: [{ ticker: "TCS", companyName: "Tata Consultancy", status: true }],
      },
    });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const results = await new HalalService(storage).check({ symbols: ["TCS"] });

    expect(fetch).not.toHaveBeenCalled();
    expect(results).toEqual([
      expect.objectContaining({
        symbol: "TCS",
        name: "Tata Consultancy",
        status: "halal",
        verified: true,
      }),
    ]);
  });

  it("writes fetched rows to extension storage", async () => {
    const storage = memoryStorage();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse([{ ticker: "TCS", companyName: "Tata Consultancy", status: true }]),
      );
    vi.stubGlobal("fetch", fetch);

    await new HalalService(storage).check({ symbols: ["TCS"] });

    expect(storage.set).toHaveBeenCalledWith({
      [HALAL_ROWS_CACHE_KEY]: expect.objectContaining({
        version: HALAL_ROWS_CACHE_VERSION,
        rows: [expect.objectContaining({ ticker: "TCS" })],
      }),
    });
  });

  it("caches the screener rows across checks", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse([{ ticker: "TCS", companyName: "Tata Consultancy", status: true }]),
      );
    vi.stubGlobal("fetch", fetch);
    const service = new HalalService();

    await service.check({ symbols: ["TCS"] });
    await service.check({ symbols: ["TCS"] });

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("refreshes the screener rows after a day", async () => {
    const rows = [{ ticker: "TCS", companyName: "Tata Consultancy", status: true }];
    const fetch = vi.fn().mockResolvedValue(jsonResponse(rows));
    vi.stubGlobal("fetch", fetch);
    const now = vi.spyOn(Date, "now").mockReturnValue(0);
    const service = new HalalService();

    await service.check({ symbols: ["TCS"] });
    await service.check({ symbols: ["TCS"] });
    expect(fetch).toHaveBeenCalledTimes(1);

    now.mockReturnValue(24 * 60 * 60_000);
    await service.check({ symbols: ["TCS"] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("falls back to the published halal list when the screener fails", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("screener unavailable"))
      .mockResolvedValueOnce(
        htmlResponse(`
          <table><tbody>
            <tr><td>1</td><td>3M India Limited</td><td>3MINDIA</td></tr>
          </tbody></table>
        `),
      );
    vi.stubGlobal("fetch", fetch);

    const results = await new HalalService().check({ symbols: ["3MINDIA", "MISSING"] });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(results).toEqual([
      expect.objectContaining({
        symbol: "3MINDIA",
        name: "3M India Limited",
        status: "halal",
        verified: true,
        agency: "Zamzam Capital",
      }),
      expect.objectContaining({
        symbol: "MISSING",
        status: "unverified",
        verified: false,
        agency: null,
      }),
    ]);
  });

  it("returns no result for an empty request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await expect(new HalalService().check({ symbols: [] })).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
