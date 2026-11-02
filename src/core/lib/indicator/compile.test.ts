import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildStudies, compileScript } from "./compile";
import type { IndicatorScript } from "./store";

const script = (source: string, id = "s1", enabled = true): IndicatorScript => ({
  id,
  name: id,
  source,
  enabled,
  updatedAt: 0,
});

const validSource = (id: string) => `
function createStudy(PineJS) {
  return {
    metainfo: { id: "${id}" },
    constructor: function () {},
    runtime: PineJS,
  };
}
`;

describe("compileScript", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("calls the user's createStudy function with the runtime", () => {
    const runtime = { marker: "PineJS" };

    const study = compileScript(script(validSource("alpha")), runtime);

    expect(study.metainfo.id).toBe("alpha");
    expect(study.runtime).toBe(runtime);
  });

  it("returns null when the source has a syntax error", () => {
    expect(compileScript(script("function createStudy( {"), {})).toBeNull();
  });

  it("returns null when the source is not a function", () => {
    expect(compileScript(script("const x = 1;"), {})).toBeNull();
  });

  it("returns null when createStudy throws", () => {
    const source = `function createStudy() { throw new Error("boom"); }`;
    expect(compileScript(script(source), {})).toBeNull();
  });

  it("returns null when the study has no metainfo id", () => {
    const source = `function createStudy() { return { metainfo: {}, constructor: function () {} }; }`;
    expect(compileScript(script(source), {})).toBeNull();
  });

  it("returns null when the study has no own constructor", () => {
    const source = `function createStudy() { return { metainfo: { id: "alpha" } }; }`;
    expect(compileScript(script(source), {})).toBeNull();
  });
});

describe("buildStudies", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("skips disabled scripts", () => {
    const studies = buildStudies(
      [script(validSource("alpha"), "a"), script(validSource("beta"), "b", false)],
      {},
    );

    expect(studies.map((study) => study.metainfo.id)).toEqual(["alpha"]);
  });

  it("skips duplicate study ids", () => {
    const studies = buildStudies(
      [script(validSource("alpha"), "a"), script(validSource("alpha"), "b")],
      {},
    );

    expect(studies).toHaveLength(1);
  });

  it("keeps distinct study ids", () => {
    const studies = buildStudies(
      [script(validSource("alpha"), "a"), script(validSource("beta"), "b")],
      {},
    );

    expect(studies.map((study) => study.metainfo.id)).toEqual(["alpha", "beta"]);
  });
});
