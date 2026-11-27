import {
  parseChartInkPage,
  parseChartInkResults,
  parseChartInkScanUrl,
} from "@atlas/core/lib/chartink/parser";
import type { ChartInkSnapshot } from "@atlas/core/lib/chartink/types";
import { registerBackgroundHandler } from "../utils/router";

const PROCESS_URL = "https://chartink.com/screener/process";
const PAGE_TIMEOUT_MS = 20_000;
const PROCESS_TIMEOUT_MS = 40_000;

function scanUrlFrom(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("A ChartInk scan URL is required.");
  }

  const url = (payload as { url?: unknown }).url;
  if (typeof url !== "string") throw new Error("A ChartInk scan URL is required.");
  return parseChartInkScanUrl(url).url;
}

function responseMessage(status: number, context: "page" | "process"): string {
  if (status === 404) return "That ChartInk scan was not found.";
  if (status === 401 || status === 403) {
    return "ChartInk rejected the request. Open ChartInk and sign in, then retry.";
  }
  if (status === 419) {
    return "ChartInk rejected the session. Open ChartInk and retry.";
  }
  return context === "page"
    ? `Could not load the ChartInk scan (HTTP ${status}).`
    : `ChartInk could not run the scan (HTTP ${status}).`;
}

/**
 * Stateless ChartInk fetcher.
 *
 * The service worker only performs the two requests needed for a fresh
 * snapshot: read the scan page for its definition and CSRF token, then post it
 * to ChartInk. Results never enter worker or extension storage.
 */
export class ChartInkService {
  install(): void {
    registerBackgroundHandler("chartink/run", (payload) => this.run(payload));
  }

  async run(payload: unknown): Promise<ChartInkSnapshot> {
    const requestedUrl = scanUrlFrom(payload);

    const pageResponse = await fetch(requestedUrl, {
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en;q=0.9",
      },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });

    if (!pageResponse.ok) {
      throw new Error(responseMessage(pageResponse.status, "page"));
    }

    const page = parseChartInkPage(
      await pageResponse.text(),
      parseChartInkScanUrl(requestedUrl).slug,
    );
    if (!page.csrfToken) {
      throw new Error("ChartInk did not provide a session token. Open ChartInk and retry.");
    }
    if (!page.scan.query && !page.scan.scanRunToken) {
      throw new Error("This ChartInk scan does not expose a runnable definition.");
    }

    // ChartInk returns only its default columns (close, %_change, volume) when
    // column_clause is omitted. The scan page carries the full select list.
    const useRunToken =
      !!page.scan.scanRunToken && (page.scan.hideFilters || page.scan.hideColumns);
    const requestBody: Record<string, string> = {};
    if (useRunToken && page.scan.scanRunToken) {
      requestBody.scan_run_token = page.scan.scanRunToken;
    }
    if ((!useRunToken || !page.scan.hideFilters) && page.scan.query) {
      requestBody.scan_clause = page.scan.query;
    }
    if ((!useRunToken || !page.scan.hideColumns) && page.scan.columnClause) {
      requestBody.column_clause = page.scan.columnClause;
    }

    const processResponse = await fetch(PROCESS_URL, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      referrer: requestedUrl,
      headers: {
        Accept: "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "X-CSRF-Token": page.csrfToken,
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(PROCESS_TIMEOUT_MS),
    });

    if (!processResponse.ok) {
      throw new Error(responseMessage(processResponse.status, "process"));
    }

    const body: unknown = await processResponse.json();
    return parseChartInkResults(body, page.scan);
  }
}

export const chartInkService = new ChartInkService();

export function installChartInk(): void {
  chartInkService.install();
}
