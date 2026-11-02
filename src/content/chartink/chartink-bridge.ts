import { installPageBridgeHandler } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import {
  CHARTINK_REQUEST,
  CHARTINK_RESPONSE,
  CHARTINK_RPC_TIMEOUT_MS,
} from "@atlas/core/lib/chartink/protocol";
import type { ChartInkSnapshot } from "@atlas/core/lib/chartink/types";

/** Content-script side of the ChartInk API. It forwards stateless run requests. */
export function installChartInkBridge(): () => void {
  return installPageBridgeHandler({
    requestType: CHARTINK_REQUEST,
    responseType: CHARTINK_RESPONSE,
    handle(request) {
      const url = typeof request.url === "string" ? request.url : "";
      return requestBackground<ChartInkSnapshot>("chartink/run", { url }, CHARTINK_RPC_TIMEOUT_MS);
    },
  });
}
