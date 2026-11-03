/** Collects host/storage subscriptions and releases them exactly once. */
export class SubscriptionBag {
  private stops: (() => void)[] = [];
  private closed = false;

  add(stop: (() => void) | null | undefined): void {
    if (!stop) return;
    if (this.closed) {
      stop();
      return;
    }
    this.stops.push(stop);
  }

  clear(): void {
    if (this.closed) return;
    this.closed = true;
    for (const stop of this.stops.splice(0)) {
      try {
        stop();
      } catch (error) {
        console.warn("[atlas:watchlist] Could not release a subscription", error);
      }
    }
  }
}
