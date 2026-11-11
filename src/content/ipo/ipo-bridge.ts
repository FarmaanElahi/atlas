import { installPageBridgeHandler } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import {
  IPO_REQUEST,
  IPO_RESPONSE,
  IPO_RPC_TIMEOUT_MS,
  isIpoRange,
} from "@atlas/core/lib/ipo/protocol";
import type { IpoSnapshot } from "@atlas/core/lib/ipo/types";

/** Content-script side of the IPO scanner API. */
export function installIpoBridge(): () => void {
  return installPageBridgeHandler({
    requestType: IPO_REQUEST,
    responseType: IPO_RESPONSE,
    handle(request) {
      return requestBackground<IpoSnapshot>(
        "ipo/scan",
        { range: isIpoRange(request.range) ? request.range : null },
        IPO_RPC_TIMEOUT_MS,
      );
    },
  });
}
