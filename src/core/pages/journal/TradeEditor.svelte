<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { SearchSymbolResultItem } from "@atlas/types/chart";
  import {
    emptyTradeInput,
    stopSideWarning,
    validateTrade,
    type Direction,
    type FillSide,
    type Trade,
    type TradeFill,
    type TradeInput,
  } from "@atlas/core/lib/journal/trade";
  import { fromIstInputValue, toIstInputValue } from "./format";

  interface Props {
    trade: Trade | null;
    onClose: () => void;
    onSaved: () => void;
  }

  let { trade, onClose, onSaved }: Props = $props();

  let draft = $state<TradeInput>(untrack(() => toDraft(trade)));
  let tagsText = $state(untrack(() => (trade ? trade.tags.join(", ") : "")));
  let saving = $state(false);
  let error = $state<string | null>(null);
  let confirmDelete = $state(false);

  let symbolQuery = $state(untrack(() => (trade ? trade.symbol.tradingSymbol : "")));
  let results = $state<SearchSymbolResultItem[]>([]);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchSequence = 0;

  const api = () => window.atlasJournal;
  const warning = $derived(stopSideWarning(draft));

  let failedLogos = $state<string[]>([]);

  function resultName(item: SearchSymbolResultItem): string {
    return item.name ?? item.full_name ?? item.symbol;
  }

  function resultTicker(item: SearchSymbolResultItem): string {
    return (item.symbol ?? "").replace(/[-.](EQ|BE|SM|ST|BZ)$/i, "");
  }

  function resultLogo(item: SearchSymbolResultItem): string | null {
    return item.logo_urls?.[0] ?? null;
  }

  function resultKey(item: SearchSymbolResultItem): string {
    return `${item.exchange ?? ""}:${item.symbol ?? ""}`;
  }

  function markLogoFailed(item: SearchSymbolResultItem): void {
    const key = resultKey(item);
    if (!failedLogos.includes(key)) failedLogos = [...failedLogos, key];
  }
  const editing = $derived(trade !== null);

  function toDraft(source: Trade | null): TradeInput {
    if (!source) return emptyTradeInput();
    return {
      symbol: { ...source.symbol },
      direction: source.direction,
      fills: source.fills.map((fill) => ({ ...fill })),
      notes: source.notes,
      tags: [...source.tags],
      stopLoss: source.stopLoss,
      target: source.target,
    };
  }

  function defaultFill(side: FillSide): TradeFill {
    return {
      id: crypto.randomUUID(),
      side,
      quantity: 1,
      price: 0,
      at: Date.now(),
      fee: 0,
    };
  }

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeydown);
    return () => {
      window.removeEventListener("keydown", onKeydown);
      if (searchTimer) clearTimeout(searchTimer);
    };
  });

  function onSymbolInput(value: string): void {
    symbolQuery = value;
    draft = { ...draft, symbol: { ...draft.symbol, tradingSymbol: value.toUpperCase() } };

    if (searchTimer) clearTimeout(searchTimer);
    const query = value.trim();
    if (query.length < 2) {
      results = [];
      return;
    }

    // Short debounce so typing does not issue one host search per keystroke.
    searchTimer = setTimeout(() => {
      const sequence = ++searchSequence;
      void window.atlasSymbols
        ?.search(query)
        .then((items) => {
          if (sequence === searchSequence) results = items.slice(0, 6);
        })
        .catch(() => {
          if (sequence === searchSequence) results = [];
        });
    }, 220);
  }

  function pickSymbol(item: SearchSymbolResultItem): void {
    const exchange = item.exchange || draft.symbol.exchange;
    const tradingSymbol = (item.symbol || "").replace(/[-.](EQ|BE|SM|ST|BZ)$/i, "");
    draft = { ...draft, symbol: { exchange: exchange.toUpperCase(), tradingSymbol } };
    symbolQuery = tradingSymbol;
    results = [];
  }

  function setDirection(direction: Direction): void {
    // Side is a role: flipping direction flips which side opens the trade.
    const fills = draft.fills.map((fill) => ({
      ...fill,
      side: (fill.side === "buy" ? "sell" : "buy") as FillSide,
    }));
    draft = { ...draft, direction, fills };
  }

  function addFill(): void {
    draft = {
      ...draft,
      fills: [...draft.fills, defaultFill(draft.direction === "long" ? "buy" : "sell")],
    };
  }

  function removeFill(id: string): void {
    draft = { ...draft, fills: draft.fills.filter((fill) => fill.id !== id) };
  }

  function patchFill(id: string, patch: Partial<TradeFill>): void {
    draft = {
      ...draft,
      fills: draft.fills.map((fill) => (fill.id === id ? { ...fill, ...patch } : fill)),
    };
  }

  async function save(): Promise<void> {
    const journal = api();
    if (!journal) {
      error = "Journal API is not available.";
      return;
    }

    const input: TradeInput = {
      ...draft,
      tags: tagsText
        .split(",")
        .map((tag) => tag.trim())
        .filter((tag) => tag !== ""),
    };

    const problem = validateTrade(input);
    if (problem) {
      error = problem;
      return;
    }

    saving = true;
    error = null;
    try {
      // Reactive state is proxied; the bridge needs plain values.
      const payload = $state.snapshot(input) as TradeInput;
      if (trade) await journal.updateTrade(trade.id, payload);
      else await journal.createTrade(payload);
      onSaved();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    const journal = api();
    if (!journal || !trade) return;

    saving = true;
    try {
      await journal.deleteTrade(trade.id);
      onSaved();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      saving = false;
    }
  }
</script>

<div
  class="atlas-journal__overlay"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}
>
  <div class="atlas-journal__dialog atlas-journal__editor" role="dialog" aria-modal="true">
    <header class="atlas-journal__dialog-head">
      <h2 class="atlas-journal__dialog-title">{editing ? "Edit trade" : "New trade"}</h2>
      <button
        class="atlas-journal__dialog-close"
        type="button"
        aria-label="Close"
        onclick={onClose}
      >
        ×
      </button>
    </header>

    <div class="atlas-journal__dialog-body">
      <div class="atlas-journal__field atlas-journal__field--symbol">
        <span class="atlas-journal__field-label">Symbol</span>
        <div class="atlas-journal__symbol-field">
          <input
            class="atlas-journal__input"
            type="text"
            placeholder="Search symbol"
            spellcheck="false"
            autocomplete="off"
            value={symbolQuery}
            oninput={(event) => onSymbolInput(event.currentTarget.value)}
          />
          <span class="atlas-journal__exchange">{draft.symbol.exchange}</span>
        </div>
        {#if results.length > 0}
          <div class="atlas-journal__results">
            {#each results as item (item.symbol + item.exchange)}
              <button class="atlas-journal__result" type="button" onclick={() => pickSymbol(item)}>
                <span class="atlas-journal__result-avatar">
                  {#if resultLogo(item) && !failedLogos.includes(resultKey(item))}
                    <img
                      src={resultLogo(item)}
                      alt=""
                      loading="lazy"
                      onerror={() => markLogoFailed(item)}
                    />
                  {:else}
                    <span aria-hidden="true">{resultName(item).charAt(0).toUpperCase()}</span>
                  {/if}
                </span>
                <span class="atlas-journal__result-text">
                  <span class="atlas-journal__result-name">{resultName(item)}</span>
                  <span class="atlas-journal__result-meta">
                    {resultTicker(item)}{item.exchange ? ` · ${item.exchange}` : ""}
                  </span>
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <div class="atlas-journal__field">
        <span class="atlas-journal__field-label">Direction</span>
        <div class="atlas-journal__segmented">
          <button
            type="button"
            class:is-active={draft.direction === "long"}
            onclick={() => setDirection("long")}
          >
            Long
          </button>
          <button
            type="button"
            class:is-active={draft.direction === "short"}
            onclick={() => setDirection("short")}
          >
            Short
          </button>
        </div>
      </div>

      <div class="atlas-journal__field">
        <span class="atlas-journal__field-label">Executions</span>
        <div class="atlas-journal__fills">
          {#each draft.fills as fill (fill.id)}
            <div class="atlas-journal__fill-row">
              <select
                class="atlas-journal__mini"
                value={fill.side}
                aria-label="Side"
                onchange={(event) =>
                  patchFill(fill.id, { side: event.currentTarget.value as FillSide })}
              >
                <option value="buy">Buy</option>
                <option value="sell">Sell</option>
              </select>
              <input
                class="atlas-journal__mini"
                type="number"
                min="0"
                step="any"
                aria-label="Quantity"
                value={fill.quantity}
                oninput={(event) =>
                  patchFill(fill.id, { quantity: Number(event.currentTarget.value) })}
              />
              <input
                class="atlas-journal__mini"
                type="number"
                min="0"
                step="any"
                aria-label="Price"
                value={fill.price}
                oninput={(event) =>
                  patchFill(fill.id, { price: Number(event.currentTarget.value) })}
              />
              <input
                class="atlas-journal__mini atlas-journal__mini--time"
                type="datetime-local"
                aria-label="Time"
                value={toIstInputValue(fill.at)}
                oninput={(event) => {
                  const at = fromIstInputValue(event.currentTarget.value);
                  if (at !== null) patchFill(fill.id, { at });
                }}
              />
              <button
                class="atlas-journal__fill-remove"
                type="button"
                aria-label="Remove execution"
                onclick={() => removeFill(fill.id)}
              >
                ×
              </button>
            </div>
          {/each}
        </div>
        <button class="atlas-journal__add-fill" type="button" onclick={addFill}>
          Add execution
        </button>
      </div>

      <div class="atlas-journal__field-row">
        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Stop loss</span>
          <input
            class="atlas-journal__input"
            type="number"
            step="any"
            value={draft.stopLoss ?? ""}
            oninput={(event) =>
              (draft = {
                ...draft,
                stopLoss:
                  event.currentTarget.value === "" ? null : Number(event.currentTarget.value),
              })}
          />
        </label>
        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Target</span>
          <input
            class="atlas-journal__input"
            type="number"
            step="any"
            value={draft.target ?? ""}
            oninput={(event) =>
              (draft = {
                ...draft,
                target: event.currentTarget.value === "" ? null : Number(event.currentTarget.value),
              })}
          />
        </label>
      </div>

      <label class="atlas-journal__field">
        <span class="atlas-journal__field-label">Tags</span>
        <input
          class="atlas-journal__input"
          type="text"
          placeholder="breakout, gap-up"
          value={tagsText}
          oninput={(event) => (tagsText = event.currentTarget.value)}
        />
      </label>

      <label class="atlas-journal__field">
        <span class="atlas-journal__field-label">Notes</span>
        <textarea
          class="atlas-journal__input atlas-journal__textarea"
          rows="3"
          placeholder="What did you see? What would you change?"
          value={draft.notes}
          oninput={(event) => (draft = { ...draft, notes: event.currentTarget.value })}></textarea>
      </label>

      {#if warning}
        <p class="atlas-journal__dialog-warning">{warning}</p>
      {/if}
      {#if error}
        <p class="atlas-journal__dialog-error" role="alert">{error}</p>
      {/if}

      <div class="atlas-journal__dialog-actions">
        {#if editing}
          {#if confirmDelete}
            <button
              class="atlas-journal__danger"
              type="button"
              disabled={saving}
              onclick={() => void remove()}
            >
              Confirm delete
            </button>
            <button
              class="atlas-journal__link"
              type="button"
              onclick={() => (confirmDelete = false)}
            >
              Cancel
            </button>
          {:else}
            <button
              class="atlas-journal__link"
              type="button"
              onclick={() => (confirmDelete = true)}
            >
              Delete
            </button>
          {/if}
        {/if}
        <span class="atlas-journal__spacer"></span>
        <button class="atlas-journal__link" type="button" onclick={onClose}>Cancel</button>
        <button
          class="atlas-journal__primary"
          type="button"
          disabled={saving}
          onclick={() => void save()}
        >
          {saving ? "Saving…" : editing ? "Save trade" : "Add trade"}
        </button>
      </div>
    </div>
  </div>
</div>
