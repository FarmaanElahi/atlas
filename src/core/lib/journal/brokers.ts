export type BrokerId = "zerodha" | "dhan" | "upstox" | "angelone" | "other";

export interface BrokerDefinition {
  id: BrokerId;
  name: string;
}

export const BROKERS: readonly BrokerDefinition[] = [
  { id: "zerodha", name: "Zerodha" },
  { id: "dhan", name: "Dhan" },
  { id: "upstox", name: "Upstox" },
  { id: "angelone", name: "Angel One" },
  { id: "other", name: "Other" },
];

export function brokerName(id: BrokerId): string {
  return BROKERS.find((broker) => broker.id === id)?.name ?? id;
}
