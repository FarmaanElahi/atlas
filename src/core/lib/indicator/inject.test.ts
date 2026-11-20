import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { chainIndicatorGetter } from "./inject";
import { indicatorStore, type IndicatorScript } from "./store";

const atlasScript = (id: string): IndicatorScript => ({
  id,
  name: id,
  source: `
function createStudy(PineJS) {
  return {
    metainfo: { id: "${id}" },
    constructor: function () {},
    runtime: PineJS,
  };
}
`,
  enabled: true,
  updatedAt: 0,
});

function fakeStorage(): NonNullable<Window["atlasStorage"]> {
  const values = new Map<string, unknown>();

  return {
    get: async <T>(key: string) => (values.has(key) ? (values.get(key) as T) : null),
    set: async <T>(key: string, value: T) => {
      values.set(key, value);
    },
    remove: async (key: string) => {
      values.delete(key);
    },
  } as unknown as NonNullable<Window["atlasStorage"]>;
}

describe("chainIndicatorGetter", () => {
  beforeEach(() => {
    window.atlasStorage = fakeStorage();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    delete window.atlasStorage;
    vi.restoreAllMocks();
  });

  it("keeps the host studies and appends Atlas studies", async () => {
    await indicatorStore.save(atlasScript("atlas"));
    const runtime = { marker: "PineJS" };
    const original = vi.fn(async () => [{ metainfo: { id: "host" } }]);

    const studies = (await chainIndicatorGetter(original).call(null, runtime)) as any[];

    expect(studies.map((study) => study.metainfo.id)).toEqual(["host", "atlas"]);
    expect(studies[1].runtime).toBe(runtime);
    expect(original).toHaveBeenCalledWith(runtime);
  });

  it("still returns Atlas studies when the host getter throws", async () => {
    await indicatorStore.save(atlasScript("atlas"));
    const original = vi.fn(async () => {
      throw new Error("broker failure");
    });

    const studies = (await chainIndicatorGetter(original).call(null, {})) as any[];

    expect(studies.map((study) => study.metainfo.id)).toEqual(["atlas"]);
  });

  it("still returns Atlas studies when the host getter returns a non-array", async () => {
    await indicatorStore.save(atlasScript("atlas"));
    const original = vi.fn(async () => null);

    const studies = (await chainIndicatorGetter(original).call(null, {})) as any[];

    expect(studies.map((study) => study.metainfo.id)).toEqual(["atlas"]);
  });

  it("returns host studies when no Atlas scripts are enabled", async () => {
    await indicatorStore.save({ ...atlasScript("atlas"), enabled: false });
    const original = vi.fn(async () => [{ metainfo: { id: "host" } }]);

    const studies = (await chainIndicatorGetter(original).call(null, {})) as any[];

    expect(studies.map((study) => study.metainfo.id)).toEqual(["host"]);
  });
});
