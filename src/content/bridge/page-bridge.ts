import { errorMessage, type PageBridgeResponse } from "@atlas/core/lib/bridge/page-bridge";

export interface PageBridgeHandlerOptions {
  requestType: string;
  responseType: string;
  handle: (request: Record<string, unknown>) => unknown | Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Isolated-world side of the shared page bridge. Feature handlers parse their
 * own request fields; this layer owns the envelope, correlation, and errors.
 */
export function installPageBridgeHandler(options: PageBridgeHandlerOptions): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source && event.source !== window) return;

    const data: unknown = event.data;
    if (!isRecord(data) || data.type !== options.requestType || typeof data.id !== "string") {
      return;
    }
    const id = data.id;

    const respond = (response: PageBridgeResponse) => {
      window.postMessage(response, window.location.origin);
    };

    void Promise.resolve()
      .then(() => options.handle(data))
      .then(
        (value) => {
          respond({
            type: options.responseType,
            id,
            ok: true,
            value,
          });
        },
        (error) => {
          respond({
            type: options.responseType,
            id,
            ok: false,
            error: errorMessage(error),
          });
        },
      );
  };

  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

/** Post a feature-owned change event to the MAIN world. */
export function postPageEvent(type: string, payload: Record<string, unknown>): void {
  window.postMessage({ ...payload, type }, window.location.origin);
}
