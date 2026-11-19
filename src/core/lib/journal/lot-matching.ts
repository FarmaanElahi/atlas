import type { MatchingPolicy } from "./types";
import type { FillSide, TradeFill } from "./trade";

export interface MatchedOrder {
  orderId: string;
  side: FillSide;
  quantity: number;
  price: number;
  at: number;
  fee: number;
  executionIds: string[];
}

export interface MatchedRun {
  direction: "long" | "short";
  fills: TradeFill[];
  /** Cost of the entry quantity the exits consumed. Drives realised P&L. */
  realizedCost: number;
  /** Cost of the entry quantity still open. */
  openCost: number;
  openQuantity: number;
}

function take(
  lots: { quantity: number; price: number }[],
  quantity: number,
  policy: MatchingPolicy,
): number {
  let cost = 0;

  if (policy === "wavg") {
    const total = lots.reduce((sum, lot) => sum + lot.quantity, 0);
    const value = lots.reduce((sum, lot) => sum + lot.quantity * lot.price, 0);
    const average = total > 0 ? value / total : 0;
    const ratio = total > 0 ? Math.max(0, 1 - quantity / total) : 0;
    for (const lot of lots) lot.quantity *= ratio;
    return average * quantity;
  }

  let remaining = quantity;
  while (remaining > 1e-9 && lots.length > 0) {
    const index = policy === "lifo" ? lots.length - 1 : 0;
    const lot = lots[index];
    if (!lot) break;
    const used = Math.min(lot.quantity, remaining);
    cost += used * lot.price;
    lot.quantity -= used;
    remaining -= used;
    if (lot.quantity <= 1e-9) lots.splice(index, 1);
  }

  return cost;
}

/**
 * Matches orders into flat-to-flat runs with lot accounting.
 *
 * A run ends when cumulative entries equal cumulative exits. Within a run the
 * policy decides which lots an exit consumed, so realised P&L and the open
 * remainder's basis differ by policy while the trade is open. Once flat they
 * agree, because every entry has been consumed.
 */
export function matchLots(orders: readonly MatchedOrder[], policy: MatchingPolicy): MatchedRun[] {
  const ordered = [...orders].sort((a, b) => a.at - b.at);
  const runs: MatchedRun[] = [];

  let direction: "long" | "short" | null = null;
  let lots: { quantity: number; price: number }[] = [];
  let fills: TradeFill[] = [];
  let realizedCost = 0;

  const reset = () => {
    direction = null;
    lots = [];
    fills = [];
    realizedCost = 0;
  };

  const openCost = () => lots.reduce((sum, lot) => sum + lot.quantity * lot.price, 0);
  const openQuantity = () => lots.reduce((sum, lot) => sum + lot.quantity, 0);
  const emit = (): void => {
    if (!direction || fills.length === 0) return;
    runs.push({
      direction,
      fills,
      realizedCost,
      openCost: openCost(),
      openQuantity: openQuantity(),
    });
    reset();
  };

  for (const order of ordered) {
    if (direction === null) direction = order.side === "buy" ? "long" : "short";
    const entrySide: FillSide = direction === "long" ? "buy" : "sell";

    if (order.side === entrySide) {
      lots.push({ quantity: order.quantity, price: order.price });
      fills.push({
        id: order.orderId,
        side: order.side,
        quantity: order.quantity,
        price: order.price,
        at: order.at,
        fee: order.fee,
        executionIds: [...order.executionIds],
      });
      continue;
    }

    let remaining = order.quantity;
    while (remaining > 1e-9) {
      const available = openQuantity();
      if (available <= 1e-9) {
        emit();
        direction = order.side === "buy" ? "long" : "short";
        lots.push({ quantity: remaining, price: order.price });
        fills.push({
          id: `${order.orderId}-open`,
          side: order.side,
          quantity: remaining,
          price: order.price,
          at: order.at,
          fee: 0,
          executionIds: [...order.executionIds],
        });
        break;
      }

      const closed = Math.min(remaining, available);
      realizedCost += take(lots, closed, policy);
      fills.push({
        id: order.orderId,
        side: order.side,
        quantity: closed,
        price: order.price,
        at: order.at,
        fee: order.fee,
        executionIds: [...order.executionIds],
      });
      remaining -= closed;

      if (openQuantity() <= 1e-9) emit();
    }
  }

  emit();
  return runs;
}
