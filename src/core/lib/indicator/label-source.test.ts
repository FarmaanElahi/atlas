import { describe, expect, it, vi } from "vitest";

import { attachCarrierLabelSource } from "./label-source";

interface HarnessOptions {
  studyInMainPane?: boolean;
  labels?: Array<Record<string, unknown>>;
}

function createHarness(options: HarnessOptions = {}) {
  const studyInMainPane = options.studyInMainPane ?? true;
  const labels = options.labels ?? [
    {
      id: "l1",
      start: 1_700_000_000_000,
      stop: 1_700_000_000_000,
      timeMs: 1_700_000_000_000,
      level: 100,
      text: "Hello",
      style: "label_down",
      size: "small",
      color: "#0c3299",
      textColor: "#ffffff",
      align: "center",
    },
  ];

  const mainSeries = {
    firstValue: () => 0,
    bars: () => ({
      size: () => 1,
      valueAt: () => [0, 10, 12, 5],
    }),
  };

  const mainPane = {
    containsMainSeries: () => true,
    defaultPriceScale: () => ({
      priceToCoordinate: () => 50,
    }),
  };

  const otherPane = {
    containsMainSeries: () => false,
    defaultPriceScale: () => ({
      priceToCoordinate: () => 80,
    }),
  };

  const study = {
    isVisible: () => true,
    graphics: () => ({
      backgrounds: () => ({
        get: (id: string) =>
          id === "label"
            ? {
                _primitivesDataById: new Map(labels.map((label, index) => [`l${index}`, label])),
              }
            : undefined,
      }),
    }),
  };

  let source: any;
  const model = {
    mainSeries: () => mainSeries,
    timeScale: () => ({
      width: () => 500,
      timeToCoordinate: () => 100,
      timePointToIndex: () => 0,
      indexToCoordinate: () => 100,
    }),
    paneForSource: (value: unknown) => {
      if (value === study) return studyInMainPane ? mainPane : otherPane;
      return mainPane;
    },
    allStudies: () => [study],
    addCustomSource: vi.fn((_name: string, factory: () => any) => {
      source = factory();
    }),
    hasCustomSource: () => false,
    removeCustomSource: vi.fn(),
  };

  const chart = { chartModel: () => model };

  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    measureText: vi.fn(() => ({ width: 10 })),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    font: "",
    fillStyle: "",
    textAlign: "center" as CanvasTextAlign,
    textBaseline: "middle" as CanvasTextBaseline,
  };

  return {
    chart,
    model,
    mainPane,
    study,
    context: context as unknown as CanvasRenderingContext2D,
    getSource: () => source,
  };
}

const renderingInfo = {
  horizontalPixelRatio: 1,
  verticalPixelRatio: 1,
  mediaSize: { width: 500, height: 500 },
};

function draw(harness: ReturnType<typeof createHarness>): void {
  const source = harness.getSource();
  const view = source.paneViews(harness.mainPane)[0];
  view.renderer().draw(harness.context, renderingInfo);
}

describe("attachCarrierLabelSource", () => {
  it("attaches and detaches the label custom source", () => {
    const harness = createHarness();
    const handle = attachCarrierLabelSource(harness.chart);

    expect(harness.model.addCustomSource).toHaveBeenCalledWith("label", expect.any(Function), 1);

    handle?.detach();
    expect(harness.model.removeCustomSource).toHaveBeenCalledWith("label");
  });

  it("renders the label carrier from a study without inspecting its identity", () => {
    const harness = createHarness();
    attachCarrierLabelSource(harness.chart);

    draw(harness);

    expect(harness.context.fillText).toHaveBeenCalled();
    expect(vi.mocked(harness.context.fillText).mock.calls[0]?.[0]).toBe("Hello");
  });

  it("skips labels from studies outside the main pane", () => {
    const harness = createHarness({ studyInMainPane: false });
    attachCarrierLabelSource(harness.chart);

    draw(harness);

    expect(harness.context.fillText).not.toHaveBeenCalled();
  });

  it("skips malformed carrier entries", () => {
    const harness = createHarness({
      labels: [{ text: "No anchor" }, { timeMs: 1_700_000_000_000, level: 100, text: "   " }],
    });
    attachCarrierLabelSource(harness.chart);

    draw(harness);

    expect(harness.context.fillText).not.toHaveBeenCalled();
  });
});
