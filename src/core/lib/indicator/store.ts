export interface IndicatorScript {
  /** Internal script id. Never used as the chart's study identity. */
  id: string;
  /** Unique display name in the Indicators page. */
  name: string;
  /** Pine JS source: one createStudy function definition. */
  source: string;
  enabled: boolean;
  updatedAt: number;
}

export interface IndicatorStore {
  getAll: () => Promise<IndicatorScript[]>;
  save: (script: IndicatorScript) => Promise<void>;
  delete: (id: string) => Promise<void>;
}

export const INDICATOR_STORAGE_KEY = "atlas.indicators.v1";

/**
 * Indicator scripts live in `chrome.storage.local` with the rest of the data.
 * The API is async; callers never read storage synchronously.
 */
export class StorageIndicatorStore implements IndicatorStore {
  private storage(): NonNullable<Window["atlasStorage"]> {
    const storage = window.atlasStorage;
    if (!storage) throw new Error("Storage is not available.");
    return storage;
  }

  async getAll(): Promise<IndicatorScript[]> {
    const value = await this.storage().get<unknown>(INDICATOR_STORAGE_KEY, { area: "local" });
    return Array.isArray(value) ? (value as IndicatorScript[]) : [];
  }

  async save(script: IndicatorScript): Promise<void> {
    const scripts = await this.getAll();
    const next = scripts.some((item) => item.id === script.id)
      ? scripts.map((item) => (item.id === script.id ? script : item))
      : [...scripts, script];

    await this.storage().set(INDICATOR_STORAGE_KEY, next, { area: "local" });
  }

  async delete(id: string): Promise<void> {
    const scripts = await this.getAll();
    const next = scripts.filter((script) => script.id !== id);
    await this.storage().set(INDICATOR_STORAGE_KEY, next, { area: "local" });
  }
}

export const indicatorStore = new StorageIndicatorStore();
