import { describe, expect, it } from "vitest";
import { parseZerodhaTradebook } from "./zerodha";

const HEADER =
  "symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time";

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

const IST = "+05:30";

describe("parseZerodhaTradebook", () => {
  it("parses one fill with IST time and an equity series suffix", () => {
    const result = parseZerodhaTradebook(
      csv("RELIANCE-EQ,INE002A01018,2026-11-03,NSE,EQ,EQ,buy,false,10,2450.5,1001,9001,10:15:30"),
    );

    expect(result.errors).toEqual([]);
    expect(result.totalRows).toBe(1);
    expect(result.executions).toHaveLength(1);
    expect(result.executions[0]).toMatchObject({
      broker: "zerodha",
      brokerTradeId: "1001",
      orderId: "9001",
      symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
      side: "buy",
      quantity: 10,
      price: 2450.5,
      fee: 0,
      executedAt: Date.parse(`2026-11-03T10:15:30${IST}`),
    });
  });

  it("accepts a day-first date and a full timestamp in the time column", () => {
    const result = parseZerodhaTradebook(
      csv("INFY,INE009A01021,03-11-2026,NSE,EQ,EQ,sell,false,5,1500,2001,9100,03-11-2026 14:05:00"),
    );

    expect(result.errors).toEqual([]);
    expect(result.executions[0]!.executedAt).toBe(Date.parse(`2026-11-03T14:05:00${IST}`));
  });

  it("synthesises a stable id when trade_id is absent", () => {
    const content = csv("TCS,INE467B01029,2026-11-03,NSE,EQ,EQ,buy,false,2,3400,,9200,09:30:00");

    const first = parseZerodhaTradebook(content).executions[0]!;
    const second = parseZerodhaTradebook(content).executions[0]!;

    expect(first.brokerTradeId).toBe(second.brokerTradeId);
    expect(first.brokerTradeId).toBe(`TCS-${Date.parse(`2026-11-03T09:30:00${IST}`)}-9200-2-3400`);
  });

  it("keeps good rows when one row is malformed", () => {
    const result = parseZerodhaTradebook(
      csv(
        "RELIANCE,INE002A01018,2026-11-03,NSE,EQ,EQ,buy,false,10,2450,1001,9001,10:15:30",
        "BROKEN,INE002A01018,not-a-date,NSE,EQ,EQ,buy,false,10,2450,1002,9002,10:16:30",
        "INFY,INE009A01021,2026-11-03,NSE,EQ,EQ,sell,false,5,1500,1003,9003,10:17:30",
      ),
    );

    expect(result.totalRows).toBe(3);
    expect(result.executions).toHaveLength(2);
    expect(result.errors).toEqual([{ row: 2, reason: "Unreadable execution time" }]);
  });

  it("rejects a file whose header lacks required columns", () => {
    const result = parseZerodhaTradebook("symbol,price\nRELIANCE,2450");

    expect(result.executions).toEqual([]);
    expect(result.errors[0]!.row).toBe(0);
    expect(result.errors[0]!.reason).toContain("trade_date");
  });

  it("reports an empty file", () => {
    const result = parseZerodhaTradebook("");

    expect(result.executions).toEqual([]);
    expect(result.errors).toEqual([{ row: 0, reason: "The file is empty" }]);
  });

  it("reads a quoted field containing a comma", () => {
    const content = [
      "symbol,trade_date,trade_type,quantity,price,trade_id,order_id,order_execution_time",
      '"NIFTY 50,SPECIAL",2026-11-03,buy,1,100,3001,7001,10:00:00',
    ].join("\n");

    const result = parseZerodhaTradebook(content);

    expect(result.errors).toEqual([]);
    expect(result.executions[0]!.symbol.tradingSymbol).toBe("NIFTY 50,SPECIAL");
  });

  it("maps a product column when the export has one", () => {
    const content = [
      "symbol,trade_date,trade_type,quantity,price,product",
      "RELIANCE,2026-11-03,buy,10,2450,MIS",
      "INFY,2026-11-03,buy,10,1500,CNC",
    ].join("\n");

    const result = parseZerodhaTradebook(content);

    expect(result.executions.map((execution) => execution.product)).toEqual([
      "intraday",
      "delivery",
    ]);
  });

  it("leaves product unknown when the export has no product column", () => {
    const result = parseZerodhaTradebook(
      csv("RELIANCE,INE002A01018,2026-11-03,NSE,EQ,EQ,buy,false,10,2450,1001,9001,10:15:30"),
    );

    expect(result.executions[0]!.product).toBe("unknown");
  });
});
