import {
  BACKGROUND_REQUEST,
  isBackgroundResponse,
  type BackgroundRequest,
} from "@atlas/core/lib/background/protocol";

/**
 * Send one typed action to the extension service worker and wait for its
 * response. The content script is the only Atlas world that can use
 * chrome.runtime directly.
 */
export function requestBackground<T>(
  action: string,
  payload?: unknown,
  timeoutMs = 60_000,
): Promise<T> {
  const request: BackgroundRequest = { type: BACKGROUND_REQUEST, action, payload };

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    // One-shot timeout guard: a terminated or missing worker must not leave
    // the page bridge pending forever.
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`Background action "${action}" timed out`));
    }, timeoutMs);

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback();
    };

    try {
      chrome.runtime.sendMessage(request, (response: unknown) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          finish(() => reject(new Error(lastError.message ?? "Background request failed")));
          return;
        }

        if (!isBackgroundResponse(response)) {
          finish(() => reject(new Error("The background response was malformed")));
          return;
        }

        if (response.ok) {
          finish(() => resolve(response.value as T));
        } else {
          finish(() => reject(new Error(response.error)));
        }
      });
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new Error(String(error))));
    }
  });
}
