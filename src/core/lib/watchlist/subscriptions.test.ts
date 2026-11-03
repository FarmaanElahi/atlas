import { describe, expect, it, vi } from "vitest";
import { SubscriptionBag } from "./subscriptions";

describe("SubscriptionBag", () => {
  it("releases each subscription once and rejects late additions", () => {
    const bag = new SubscriptionBag();
    const first = vi.fn();
    const second = vi.fn();
    const late = vi.fn();

    bag.add(first);
    bag.add(second);
    bag.clear();
    bag.clear();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    bag.add(late);
    expect(late).toHaveBeenCalledTimes(1);
  });
});
