export function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// The host contract is event-driven: chartReady resolves, or onChartReady calls back.
// There is deliberately no timeout here; a missing callback is a host failure, not a race to mask.
export function whenChartReady(widget: any): Promise<void> {
  if (!widget) return Promise.resolve();

  if (typeof widget.chartReady === "function") {
    try {
      const ready = widget.chartReady();
      if (ready && typeof ready.then === "function") return ready as Promise<void>;
    } catch (error) {
      console.warn("[atlas] chartReady failed", error);
    }
  }

  if (typeof widget.onChartReady === "function") {
    return new Promise<void>((resolve) => {
      try {
        widget.onChartReady(() => resolve());
      } catch (error) {
        console.warn("[atlas] onChartReady failed", error);
        resolve();
      }
    });
  }

  return Promise.resolve();
}
