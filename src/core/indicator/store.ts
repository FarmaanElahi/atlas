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
 * Interim store. The API is async because the shared chrome.storage adapter that
 * replaces this will be async; callers must not depend on synchronous reads.
 */
export class LocalIndicatorStore implements IndicatorStore {
  async getAll(): Promise<IndicatorScript[]> {
    const raw = window.localStorage.getItem(INDICATOR_STORAGE_KEY);
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw) as IndicatorScript[];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("[atlas:indicators] Could not read scripts:", error);
      return [];
    }
  }

  async save(script: IndicatorScript): Promise<void> {
    const scripts = await this.getAll();
    const next = scripts.some((item) => item.id === script.id)
      ? scripts.map((item) => (item.id === script.id ? script : item))
      : [...scripts, script];

    window.localStorage.setItem(INDICATOR_STORAGE_KEY, JSON.stringify(next));
  }

  async delete(id: string): Promise<void> {
    const scripts = await this.getAll();
    const next = scripts.filter((script) => script.id !== id);
    window.localStorage.setItem(INDICATOR_STORAGE_KEY, JSON.stringify(next));
  }
}

export const indicatorStore = new LocalIndicatorStore();
