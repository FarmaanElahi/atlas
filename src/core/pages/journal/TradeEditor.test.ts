import { mount, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { JournalApi } from "@atlas/core/lib/journal/journal";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { Trade } from "@atlas/core/lib/journal/trade";
import TradeEditor from "./TradeEditor.svelte";
import { toIstInputValue } from "./format";

let component: ReturnType<typeof mount> | undefined;
let target: HTMLDivElement | undefined;

function render(trade: Trade, onSaved = vi.fn()): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(TradeEditor, {
    target,
    props: { trade, onClose: vi.fn(), onSaved },
  });
  return target;
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasJournal;
  delete window.atlasSymbols;
});

function trade(): Trade {
  const now = Date.now();
  return {
    id: "t1",
    journalId: "j1",
    source: "manual",
    accountId: null,
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    fills: [
      {
        id: "f1",
        side: "buy",
        quantity: 10,
        price: 2500.5,
        at: now,
        fee: 0,
        executionIds: [],
      },
    ],
    notes: "",
    tags: [],
    stopLoss: 2400,
    target: 2600,
    createdAt: now,
    updatedAt: now,
  };
}

describe("TradeEditor", () => {
  it("renders each fill with ui-sdk controls and the trade values", async () => {
    const tradeData = trade();
    const root = render(tradeData);
    await tick();

    expect(root.querySelector('[data-slot="select-trigger"]')?.textContent).toContain("Buy");
    expect(root.querySelector<HTMLInputElement>('input[aria-label="Quantity"]')?.value).toBe("10");
    expect(root.querySelector<HTMLInputElement>('input[aria-label="Price"]')?.value).toBe(
      "2,500.5",
    );

    // The segments follow the locale order: month, day, year.
    const at = tradeData.fills[0]?.at ?? 0;
    expect(at).toBeGreaterThan(0);
    const [year, month, day] = toIstInputValue(at).slice(0, 10).split("-");
    expect(
      [...root.querySelectorAll<HTMLInputElement>('input[data-slot="date-input-segment"]')].map(
        (input) => input.value,
      ),
    ).toEqual([month, day, year]);
  });

  it("adds and removes an execution row", async () => {
    const root = render(trade());
    await tick();

    const add = [...root.querySelectorAll("button")].find(
      (button) => button.textContent.trim() === "Add execution",
    );
    add?.click();
    await tick();

    expect(root.querySelectorAll('[data-slot="select-trigger"]')).toHaveLength(2);

    root.querySelector<HTMLButtonElement>('[aria-label="Remove execution"]')?.click();
    await tick();

    expect(root.querySelectorAll('[data-slot="select-trigger"]')).toHaveLength(1);
  });

  it("shows the current symbol and picks a new one from the combobox", async () => {
    const current = render(trade());
    await tick();
    expect(current.querySelector<HTMLInputElement>('input[aria-label="Symbol"]')?.value).toBe(
      "RELIANCE",
    );
    unmount(component!);
    target?.remove();
    component = undefined;
    target = undefined;

    window.atlasSymbols = {
      search: vi.fn(async () => [
        {
          symbol: "TCS",
          exchange: "NSE",
          ticker: "TCS",
          Ticker_t: "TCS",
          Sym_t: "TCS",
          name: "Tata Consultancy Services",
          full_name: "Tata Consultancy Services Limited",
          logo_urls: [],
        },
      ]),
    } as unknown as SymbolsApi;

    const root = render(null as unknown as Trade);
    await tick();
    const input = root.querySelector<HTMLInputElement>('input[aria-label="Symbol"]');
    expect(input).not.toBeNull();
    input!.value = "TCS";
    input!.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector('[data-slot="combobox-item"]')).not.toBeNull();
    });
    root.querySelector<HTMLElement>('[data-slot="combobox-item"]')?.click();
    await tick();

    expect(root.querySelector<HTMLInputElement>('input[aria-label="Symbol"]')?.value).toBe("TCS");
  });

  it("renders tags as tokens and saves the remaining ones", async () => {
    const tradeData = trade();
    tradeData.tags = ["breakout", "gap-up"];
    const updateTrade = vi.fn().mockResolvedValue(undefined);
    window.atlasJournal = { updateTrade } as unknown as JournalApi;
    const root = render(tradeData);
    await tick();

    const tokens = [...root.querySelectorAll<HTMLElement>('[data-slot="token-input-token"]')].map(
      (token) => token.textContent.trim(),
    );
    expect(tokens).toEqual(["breakout", "gap-up"]);

    root.querySelector<HTMLButtonElement>('[aria-label="Remove breakout"]')?.click();
    await tick();

    [...root.querySelectorAll("button")]
      .find((button) => button.textContent.trim() === "Save trade")
      ?.click();

    await vi.waitFor(() => expect(updateTrade).toHaveBeenCalledTimes(1));
    const [, input] = updateTrade.mock.calls[0] as [string, { tags: string[] }];
    expect(input.tags).toEqual(["gap-up"]);
  });

  it("saves the numeric and datetime controls as a trade input", async () => {
    const updateTrade = vi.fn().mockResolvedValue(undefined);
    window.atlasJournal = { updateTrade } as unknown as JournalApi;
    const onSaved = vi.fn();
    const root = render(trade(), onSaved);
    await tick();

    [...root.querySelectorAll("button")]
      .find((button) => button.textContent.trim() === "Save trade")
      ?.click();

    await vi.waitFor(() => expect(updateTrade).toHaveBeenCalledTimes(1));
    const [id, input] = updateTrade.mock.calls[0] as [string, { fills: { price: number }[] }];
    expect(id).toBe("t1");
    expect(input.fills[0]?.price).toBe(2500.5);
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });
});
