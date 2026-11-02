import {
  BACKGROUND_RESPONSE,
  errorMessage,
  isBackgroundRequest,
  type BackgroundResponse,
} from "@atlas/core/lib/background/protocol";

type BackgroundHandler = (payload: unknown) => unknown | Promise<unknown>;

const handlers = new Map<string, BackgroundHandler>();

export function registerBackgroundHandler(action: string, handler: BackgroundHandler): void {
  handlers.set(action, handler);
}

/** One runtime listener for every feature action. Installed by the worker entry. */
export function installBackgroundRouter(): void {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isBackgroundRequest(message)) return false;

    const handler = handlers.get(message.action);
    if (!handler) {
      sendResponse({
        type: BACKGROUND_RESPONSE,
        ok: false,
        error: `Unknown background action: ${message.action}`,
      } satisfies BackgroundResponse);
      return false;
    }

    void Promise.resolve()
      .then(() => handler(message.payload))
      .then(
        (value) => {
          sendResponse({
            type: BACKGROUND_RESPONSE,
            ok: true,
            value,
          } satisfies BackgroundResponse);
        },
        (error) => {
          sendResponse({
            type: BACKGROUND_RESPONSE,
            ok: false,
            error: errorMessage(error),
          } satisfies BackgroundResponse);
        },
      );

    return true;
  });
}
