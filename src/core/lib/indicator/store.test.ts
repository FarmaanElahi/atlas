import { beforeEach, describe, expect, it } from "vitest";

import { INDICATOR_STORAGE_KEY, LocalIndicatorStore } from "./store";

const script = (id: string, name = id) => ({
  id,
  name,
  source: `function createStudy() { return {}; }`,
  enabled: true,
  updatedAt: 1,
});

describe("LocalIndicatorStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns an empty list when nothing is stored", async () => {
    const store = new LocalIndicatorStore();
    await expect(store.getAll()).resolves.toEqual([]);
  });

  it("saves and reads a script", async () => {
    const store = new LocalIndicatorStore();
    const record = script("a", "Alpha");

    await store.save(record);

    await expect(store.getAll()).resolves.toEqual([record]);
  });

  it("replaces an existing script by id", async () => {
    const store = new LocalIndicatorStore();
    await store.save(script("a", "Alpha"));
    await store.save({
      ...script("a", "Alpha"),
      source: "function createStudy() { return { x: 1 }; }",
    });

    const scripts = await store.getAll();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.source).toContain("x: 1");
  });

  it("deletes a script", async () => {
    const store = new LocalIndicatorStore();
    await store.save(script("a"));
    await store.save(script("b"));

    await store.delete("a");

    const scripts = await store.getAll();
    expect(scripts.map((item) => item.id)).toEqual(["b"]);
  });

  it("returns an empty list when stored data is corrupt", async () => {
    window.localStorage.setItem(INDICATOR_STORAGE_KEY, "{");
    const store = new LocalIndicatorStore();

    await expect(store.getAll()).resolves.toEqual([]);
  });

  it("returns an empty list when stored data is not an array", async () => {
    window.localStorage.setItem(INDICATOR_STORAGE_KEY, "{}");
    const store = new LocalIndicatorStore();

    await expect(store.getAll()).resolves.toEqual([]);
  });
});
