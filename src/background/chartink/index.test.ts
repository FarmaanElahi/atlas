import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartInkService } from "./index";

function page(overrides: Record<string, unknown> = {}): string {
  const payload = {
    id: 11512180,
    name: "CommittedBuyinG",
    slug: "committedbuying-201",
    atlas_query: "( {cash} ( latest close >= 10 ) )",
    hide_filters: false,
    hide_columns: false,
    ...overrides,
  };
  const attr = JSON.stringify(payload).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  return `<meta name="csrf-token" content="token"><scanner :scan-json="${attr}"></scanner>`;
}

function response(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ChartInkService", () => {
  it("loads the scan page and posts its query with the CSRF token", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => page(),
      })
      .mockResolvedValueOnce(
        response({
          data: [
            {
              sr: 1,
              nsecode: "DIXON",
              name: "Dixon Technologies Ltd",
              close: 12319,
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetch);

    const snapshot = await new ChartInkService().run({
      url: "https://chartink.com/screener/committedbuying-201",
    });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://chartink.com/screener/committedbuying-201");
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ credentials: "include" });
    expect(fetch.mock.calls[1]?.[0]).toBe("https://chartink.com/screener/process");
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      credentials: "include",
      headers: expect.objectContaining({
        "X-CSRF-Token": "token",
        "X-Requested-With": "XMLHttpRequest",
      }),
    });
    expect(JSON.parse(String((fetch.mock.calls[1]?.[1] as RequestInit).body))).toEqual({
      scan_clause: "( {cash} ( latest close >= 10 ) )",
    });
    expect(snapshot.rows[0]).toMatchObject({ tradingSymbol: "DIXON" });
  });

  it("uses a run token when the scan hides its filters", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => page({ atlas_query: "", hide_filters: true, scan_run_token: "run-1" }),
      })
      .mockResolvedValueOnce(response({ data: [] }));
    vi.stubGlobal("fetch", fetch);

    await new ChartInkService().run({ url: "https://chartink.com/screener/committedbuying-201" });

    expect(JSON.parse(String((fetch.mock.calls[1]?.[1] as RequestInit).body))).toEqual({
      scan_run_token: "run-1",
    });
  });

  it("surfaces a session rejection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 419,
      }),
    );

    await expect(
      new ChartInkService().run({ url: "https://chartink.com/screener/committedbuying-201" }),
    ).rejects.toThrow("Open ChartInk and retry");
  });

  it("rejects a non-ChartInk URL before fetching", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await expect(
      new ChartInkService().run({ url: "https://example.com/screener/x" }),
    ).rejects.toThrow("chartink.com");
    expect(fetch).not.toHaveBeenCalled();
  });
});
