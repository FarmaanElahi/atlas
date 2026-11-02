import {
  isStorageRequest,
  STORAGE_CHANGED,
  STORAGE_RESPONSE,
  type StorageChanges,
  type StorageRequest,
  type StorageResponse,
} from "@atlas/core/lib/storage/protocol";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function handleStorageRequest(request: StorageRequest): Promise<StorageResponse> {
  try {
    switch (request.op) {
      case "get": {
        const values = await chrome.storage.sync.get(request.key);
        return {
          type: STORAGE_RESPONSE,
          id: request.id,
          ok: true,
          value: values[request.key] ?? null,
        };
      }
      case "set": {
        await chrome.storage.sync.set({ [request.key]: request.value });
        return { type: STORAGE_RESPONSE, id: request.id, ok: true };
      }
      case "remove": {
        await chrome.storage.sync.remove(request.key);
        return { type: STORAGE_RESPONSE, id: request.id, ok: true };
      }
    }
  } catch (error) {
    return {
      type: STORAGE_RESPONSE,
      id: request.id,
      ok: false,
      error: errorMessage(error),
    };
  }
}

/**
 * Runs in the isolated content-script world, the only Atlas context with
 * access to chrome.storage. Requests come from the MAIN-world StorageApi via
 * window.postMessage.
 */
export function installStorageBridge(): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source && event.source !== window) return;

    if (!isStorageRequest(event.data)) return;

    void handleStorageRequest(event.data).then((response) => {
      window.postMessage(response, window.location.origin);
    });
  };

  const onStorageChanged = (changes: StorageChanges, areaName: string) => {
    if (areaName !== "sync") return;

    window.postMessage({ type: STORAGE_CHANGED, changes }, window.location.origin);
  };

  window.addEventListener("message", onMessage);
  chrome.storage.onChanged.addListener(onStorageChanged);

  return () => {
    window.removeEventListener("message", onMessage);
    chrome.storage.onChanged.removeListener(onStorageChanged);
  };
}
