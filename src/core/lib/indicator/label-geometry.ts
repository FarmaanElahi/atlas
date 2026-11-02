/**
 * Chart geometry adapter for the label renderer.
 *
 * All library coordinate helpers work in media (CSS) pixels. The renderer sets
 * the device-pixel transform itself. Times crossing this boundary are epoch
 * seconds; studies emit milliseconds, so the adapter converts before storing.
 */

export interface LabelGeometry {
  /** Media pixels. */
  readonly width: number;
  timeToX(timeSec: number): number | null;
  timeToIndex(timeSec: number): number | null;
  indexToX(index: number): number;
  priceToY(price: number): number | null;
  high(index: number): number | null;
  low(index: number): number | null;
}

/**
 * Resolve the series lazily: the chart swaps its main series on symbol and
 * interval changes, so nothing is captured at attach time.
 */
export function chartGeometry(model: any): LabelGeometry {
  const series = () => model.mainSeries?.();

  const timeScale = () => model.timeScale?.();
  const priceScale = () => {
    const current = series();
    const pane = (current ? model.paneForSource?.(current) : null) ?? model.panes?.()[0];
    return pane?.defaultPriceScale?.();
  };

  return {
    get width() {
      return timeScale()?.width?.() ?? 0;
    },
    timeToX: (timeSec) => timeScale()?.timeToCoordinate?.(timeSec) ?? null,
    timeToIndex: (timeSec) => timeScale()?.timePointToIndex?.(timeSec, 1) ?? null,
    indexToX: (index) => timeScale()?.indexToCoordinate?.(index) ?? 0,
    priceToY: (price) => {
      const scale = priceScale();
      if (!scale) return null;
      const current = series();
      const first = current?.firstValue?.();
      return scale.priceToCoordinate?.(price, first) ?? null;
    },
    high: (index) => {
      const bars = series()?.bars?.();
      if (!bars || index < 0 || index >= bars.size()) return null;
      const bar = bars.valueAt(index);
      return bar ? bar[2] : null;
    },
    low: (index) => {
      const bars = series()?.bars?.();
      if (!bars || index < 0 || index >= bars.size()) return null;
      const bar = bars.valueAt(index);
      return bar ? bar[3] : null;
    },
  };
}
