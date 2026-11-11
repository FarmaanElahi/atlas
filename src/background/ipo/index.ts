import { buildIpoScanRequest, parseIpoScanResponse } from "@atlas/core/lib/ipo/parser";
import { IPO_SCAN_URL, isIpoRange, type IpoRange } from "@atlas/core/lib/ipo/protocol";
import type { IpoSnapshot } from "@atlas/core/lib/ipo/types";
import { registerBackgroundHandler } from "../utils/router";

const SCAN_TIMEOUT_MS = 20_000;

function rangeFrom(payload: unknown): IpoRange | null {
  if (typeof payload !== "object" || payload === null) return null;
  const range = (payload as { range?: unknown }).range;
  return isIpoRange(range) ? range : null;
}

export class IpoService {
  install(): void {
    registerBackgroundHandler("ipo/scan", (payload) => this.scan(payload));
  }

  async scan(payload: unknown): Promise<IpoSnapshot> {
    const range = rangeFrom(payload);
    if (!range) throw new Error("A valid IPO range is required.");

    const response = await fetch(IPO_SCAN_URL, {
      method: "POST",
      cache: "no-store",
      credentials: "omit",
      headers: {
        Accept: "application/json",
        "Content-Type": "text/plain;charset=UTF-8",
      },
      body: JSON.stringify(buildIpoScanRequest()),
      signal: AbortSignal.timeout(SCAN_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`The TradingView IPO scanner returned HTTP ${response.status}.`);
    }

    return parseIpoScanResponse(await response.json(), range);
  }
}

export const ipoService = new IpoService();

export function installIpo(): void {
  ipoService.install();
}
