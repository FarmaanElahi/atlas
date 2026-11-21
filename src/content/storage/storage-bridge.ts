import { installPageBridgeHandler, postPageEvent } from "../bridge/page-bridge";
import {
  isStorageRequest,
  STORAGE_CHANGED,
  STORAGE_REQUEST,
  STORAGE_RESPONSE,
  type StorageRequest,
  type StorageResponse,
} from "@atlas/core/lib/storage/protocol";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function requireKey(request: StorageRequest): string {
  if (typeof request.key !== "string" || request.key === "") {
    throw new Error("Storage key is required");
  }
  return request.key;
}

export async function handleStorageRequest(request: StorageRequest): Promise<StorageResponse> {
  try {
    const key = requireKey(request);

    switch (request.op) {
      case "get": {
        const values = await chrome.storage.local.get(key);
        return {
          type: STORAGE_RESPONSE,
          id: request.id,
          ok: true,
          value: values[key] ?? null,
        };
      }
      case "set": {
        await chrome.storage.local.set({ [key]: request.value });
        return { type: STORAGE_RESPONSE, id: request.id, ok: true };
      }
      case "remove": {
        await chrome.storage.local.remove(key);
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
  const cleanupBridge = installPageBridgeHandler({
    requestType: STORAGE_REQUEST,
    responseType: STORAGE_RESPONSE,
    async handle(request) {
      if (!isStorageRequest(request)) throw new Error("Invalid storage request");

      const response = await handleStorageRequest(request);
      if (!response.ok) throw new Error(response.error);
      return response.value;
    },
  });

  const onStorageChanged = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName !== "local") return;

    postPageEvent(STORAGE_CHANGED, { area: areaName, changes });
  };

  chrome.storage.onChanged.addListener(onStorageChanged);

  return () => {
    cleanupBridge();
    chrome.storage.onChanged.removeListener(onStorageChanged);
  };
}
