import { installPageBridgeHandler } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import {
  HALAL_REQUEST,
  HALAL_RESPONSE,
  HALAL_RPC_TIMEOUT_MS,
} from "@atlas/core/lib/halal/protocol";
import type { HalalStockResult } from "@atlas/core/lib/halal/types";

/** Content-script side of the halal stock status API. */
export function installHalalBridge(): () => void {
  return installPageBridgeHandler({
    requestType: HALAL_REQUEST,
    responseType: HALAL_RESPONSE,
    handle(request) {
      const symbols = Array.isArray(request.symbols)
        ? request.symbols.filter((value): value is string => typeof value === "string")
        : [];
      return requestBackground<HalalStockResult[]>(
        "halal/check",
        { symbols },
        HALAL_RPC_TIMEOUT_MS,
      );
    },
  });
}
