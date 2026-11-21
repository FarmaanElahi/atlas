import { describe, expect, it } from "vitest";
import {
  BACKUP_INTERVAL_MS,
  buildBackupFile,
  isBackedUpKey,
  isBackupDue,
  nextDueAt,
  parseBackupFile,
  pruneIds,
  stripExecutions,
} from "./bundle";

describe("backup allowlist", () => {
  it("includes user data and excludes caches and backup state", () => {
    expect(isBackedUpKey("atlas.watchlist.v1.tv.dhan.co.settings")).toBe(true);
    expect(isBackedUpKey("atlas.chartink.v1.scans")).toBe(true);
    expect(isBackedUpKey("atlas.ipo.v1.range")).toBe(true);
    expect(isBackedUpKey("atlas.journal.v1.settings")).toBe(true);
    expect(isBackedUpKey("atlas.journal.v2.ledger")).toBe(true);
    expect(isBackedUpKey("atlas.journal.v2.executions")).toBe(true);
    expect(isBackedUpKey("atlas.indicators.v1")).toBe(true);

    expect(isBackedUpKey("atlas.earnings.v1.cache")).toBe(false);
    expect(isBackedUpKey("atlas.halal.v1.rows")).toBe(false);
    expect(isBackedUpKey("atlas.backup.v1.state")).toBe(false);
    expect(isBackedUpKey("atlas.migration.v1.storage")).toBe(false);
  });
});

describe("executions payload", () => {
  it("drops the raw CSV and clears hasRaw but keeps import metadata", () => {
    const value = {
      version: 2,
      executions: [{ id: "e1" }],
      imports: [{ id: "i1", hasRaw: true, totalRows: 10 }],
      raw: { i1: "symbol,side\nRELIANCE,buy" },
    };

    const stripped = stripExecutions(value) as Record<string, unknown>;
    expect(stripped.raw).toBeUndefined();
    expect(stripped.imports).toEqual([{ id: "i1", hasRaw: false, totalRows: 10 }]);
    expect(stripped.executions).toEqual([{ id: "e1" }]);
  });
});

describe("buildBackupFile", () => {
  it("keeps only allowlisted keys and strips executions", () => {
    const file = buildBackupFile(
      {
        "atlas.journal.v2.ledger": { trades: [] },
        "atlas.journal.v2.executions": { version: 2, imports: [], raw: { a: "csv" } },
        "atlas.earnings.v1.cache": { rows: [] },
      },
      "manual",
      1_000,
      "0.1.0",
    );

    expect(file.version).toBe(1);
    expect(file.kind).toBe("manual");
    expect(file.createdAt).toBe(1_000);
    expect(Object.keys(file.keys)).toEqual([
      "atlas.journal.v2.ledger",
      "atlas.journal.v2.executions",
    ]);
    expect((file.keys["atlas.journal.v2.executions"] as { raw?: unknown }).raw).toBeUndefined();
  });
});

describe("parseBackupFile", () => {
  it("accepts a version 1 file", () => {
    const file = parseBackupFile({
      version: 1,
      createdAt: 1_000,
      kind: "auto",
      appVersion: "0.1.0",
      keys: { "atlas.ipo.v1.range": 30 },
    });
    expect(file.keys).toEqual({ "atlas.ipo.v1.range": 30 });
  });

  it("refuses a newer schema", () => {
    expect(() => parseBackupFile({ version: 2, createdAt: 1_000, keys: {} })).toThrow(/schema/i);
  });

  it("refuses a file with no keys", () => {
    expect(() => parseBackupFile({ version: 1, createdAt: 1_000 })).toThrow(/keys/i);
  });
});

describe("schedule", () => {
  it("is due only after the interval for daily", () => {
    const last = 10_000;
    expect(isBackupDue("daily", null, 0)).toBe(true);
    expect(isBackupDue("daily", last, last + BACKUP_INTERVAL_MS - 1)).toBe(false);
    expect(isBackupDue("daily", last, last + BACKUP_INTERVAL_MS)).toBe(true);
    expect(isBackupDue("manual", null, 10_000_000)).toBe(false);
  });

  it("reports the next due time only for daily", () => {
    expect(nextDueAt("manual", 10_000)).toBeNull();
    expect(nextDueAt("daily", null)).toBeNull();
    expect(nextDueAt("daily", 10_000)).toBe(10_000 + BACKUP_INTERVAL_MS);
  });
});

describe("pruneIds", () => {
  it("returns everything beyond the newest seven", () => {
    const files = Array.from({ length: 10 }, (_, index) => ({
      id: `f${index}`,
      createdAt: index,
    }));

    expect(pruneIds(files)).toEqual(["f2", "f1", "f0"]);
  });
});
