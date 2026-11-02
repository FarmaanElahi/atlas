import { installPageBridgeHandler, postPageEvent } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import { parseEarningsCache } from "@atlas/core/lib/earnings/calendar";
import {
  EARNINGS_CACHE_KEY,
  EARNINGS_CHANGED,
  EARNINGS_REQUEST,
  EARNINGS_RESPONSE,
  EARNINGS_RPC_TIMEOUT_MS,
} from "@atlas/core/lib/earnings/protocol";
import type { EarningsCalendar } from "@atlas/core/lib/earnings/types";

/**
 * Content-script side of the Earnings API. It forwards page requests to the
 * service worker and relays cache writes back to open pages.
 */
export function installEarningsBridge(): () => void {
  const cleanupBridge = installPageBridgeHandler({
    requestType: EARNINGS_REQUEST,
    responseType: EARNINGS_RESPONSE,
    handle(request) {
      const force = request.force === true;
      return requestBackground<EarningsCalendar>(
        "earnings/request",
        { force },
        EARNINGS_RPC_TIMEOUT_MS,
      );
    },
  });

  const onStorageChanged = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ) => {
    if (areaName !== "local") return;

    const record = parseEarningsCache(changes[EARNINGS_CACHE_KEY]?.newValue);
    if (!record) return;

    postPageEvent(EARNINGS_CHANGED, {
      calendar: {
        events: record.events,
        fetchedAt: record.fetchedAt,
        stale: false,
      },
    });
  };

  chrome.storage.onChanged.addListener(onStorageChanged);

  return () => {
    cleanupBridge();
    chrome.storage.onChanged.removeListener(onStorageChanged);
  };
}
