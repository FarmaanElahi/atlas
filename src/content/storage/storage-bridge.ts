import { installPageBridgeHandler, postPageEvent } from "../bridge/page-bridge";
import {
  isStorageArea,
  isStorageRequest,
  STORAGE_CHANGED,
  STORAGE_MIGRATION_KEY,
  STORAGE_REQUEST,
  STORAGE_RESPONSE,
  type StorageMigrationReport,
  type StorageRequest,
  type StorageResponse,
} from "@atlas/core/lib/storage/protocol";
import { INDICATOR_STORAGE_KEY } from "@atlas/core/lib/indicator/store";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;

  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => deepEqual(value, b[index]));
  }

  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => key in b && deepEqual(a[key], b[key]))
    );
  }

  return false;
}

function requireKey(request: StorageRequest): string {
  if (typeof request.key !== "string" || request.key === "") {
    throw new Error("Storage key is required");
  }
  return request.key;
}

let defaultArea: Promise<"sync" | "local"> | null = null;

/**
 * Before the one-click migration the default stays on sync so existing data is
 * still readable. The marker flips it to local; changes to the marker clear the
 * cache so every tab follows.
 */
function resolveDefaultArea(): Promise<"sync" | "local"> {
  defaultArea ??= chrome.storage.local
    .get(STORAGE_MIGRATION_KEY)
    .then((values) => (values[STORAGE_MIGRATION_KEY] ? "local" : "sync"));
  return defaultArea;
}

async function areaStore(request: StorageRequest): Promise<chrome.storage.StorageArea> {
  const area = request.area ?? (await resolveDefaultArea());
  return area === "local" ? chrome.storage.local : chrome.storage.sync;
}

export async function handleStorageRequest(request: StorageRequest): Promise<StorageResponse> {
  try {
    if (request.op === "migrate") {
      const report = await migrateToLocal();
      return { type: STORAGE_RESPONSE, id: request.id, ok: true, value: report };
    }

    const key = requireKey(request);
    const store = await areaStore(request);

    switch (request.op) {
      case "get": {
        const values = await store.get(key);
        return {
          type: STORAGE_RESPONSE,
          id: request.id,
          ok: true,
          value: values[key] ?? null,
        };
      }
      case "set": {
        await store.set({ [key]: request.value });
        return { type: STORAGE_RESPONSE, id: request.id, ok: true };
      }
      case "remove": {
        await store.remove(key);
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
 * Copies every sync key and the indicator scripts into local, verifies the
 * copies, then marks the migration and drops the sync originals. If anything
 * fails verification, the default stays on sync and nothing is removed.
 *
 * Temporary: delete with the Migration page once every device has moved.
 */
async function migrateToLocal(): Promise<StorageMigrationReport> {
  const syncValues = await chrome.storage.sync.get(null);
  const keys = Object.keys(syncValues);
  const report: StorageMigrationReport = {
    copied: 0,
    verified: 0,
    removed: 0,
    indicators: false,
    skipped: [],
  };

  if (keys.length > 0) {
    await chrome.storage.local.set(syncValues);
    report.copied = keys.length;

    const localValues = await chrome.storage.local.get(keys);
    for (const key of keys) {
      if (deepEqual(syncValues[key], localValues[key])) report.verified += 1;
      else report.skipped.push(key);
    }
  }

  const raw = window.localStorage.getItem(INDICATOR_STORAGE_KEY);
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      await chrome.storage.local.set({ [INDICATOR_STORAGE_KEY]: parsed });
      const stored = await chrome.storage.local.get(INDICATOR_STORAGE_KEY);
      if (deepEqual(parsed, stored[INDICATOR_STORAGE_KEY])) {
        report.indicators = true;
        window.localStorage.removeItem(INDICATOR_STORAGE_KEY);
      } else {
        report.skipped.push(INDICATOR_STORAGE_KEY);
      }
    } catch {
      report.skipped.push(INDICATOR_STORAGE_KEY);
    }
  }

  if (report.skipped.length > 0) return report;

  await chrome.storage.local.set({
    [STORAGE_MIGRATION_KEY]: {
      version: 1,
      completedAt: Date.now(),
      copied: report.copied,
      indicators: report.indicators,
    },
  });
  defaultArea = Promise.resolve("local");

  if (keys.length > 0) {
    try {
      await chrome.storage.sync.remove(keys);
      report.removed = keys.length;
    } catch {
      // Local is verified and is now the source; stale sync copies are harmless.
      report.skipped.push("sync-cleanup");
    }
  }

  return report;
}

/**
 * Runs in the isolated content-script world, the only Atlas context with
 * access to chrome.storage. Requests come from the MAIN-world StorageApi via
 * window.postMessage.
 */
export function installStorageBridge(): () => void {
  defaultArea = null;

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
    if (!isStorageArea(areaName)) return;
    if (areaName === "local" && changes[STORAGE_MIGRATION_KEY]) defaultArea = null;

    postPageEvent(STORAGE_CHANGED, { area: areaName, changes });
  };

  chrome.storage.onChanged.addListener(onStorageChanged);

  return () => {
    cleanupBridge();
    chrome.storage.onChanged.removeListener(onStorageChanged);
  };
}
