import { describe, expect, it } from "vitest";
import type { IpoColumnKey } from "@atlas/core/lib/ipo/columns";
import { ipoLayoutForWidth, visibleIpoColumns } from "./layout";

const all: IpoColumnKey[] = ["listed", "last", "change", "sinceListing", "sinceIpo", "issue"];

describe("IPO layout", () => {
  it("tiers the width", () => {
    expect(ipoLayoutForWidth(400)).toBe("tiny");
    expect(ipoLayoutForWidth(459)).toBe("tiny");
    expect(ipoLayoutForWidth(460)).toBe("compact");
    expect(ipoLayoutForWidth(559)).toBe("compact");
    expect(ipoLayoutForWidth(560)).toBe("full");
  });

  it("keeps last and change in tiny", () => {
    expect(visibleIpoColumns("tiny", all)).toEqual(["last", "change"]);
  });

  it("keeps four columns in compact", () => {
    expect(visibleIpoColumns("compact", all)).toEqual(["listed", "last", "change", "sinceIpo"]);
  });

  it("keeps every column in full", () => {
    expect(visibleIpoColumns("full", all)).toEqual(all);
  });

  it("never turns on a column the user hid", () => {
    expect(visibleIpoColumns("compact", ["last"])).toEqual(["last"]);
    expect(visibleIpoColumns("tiny", ["listed"])).toEqual([]);
  });
});
