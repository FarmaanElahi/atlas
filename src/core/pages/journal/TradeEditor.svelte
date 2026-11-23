<script lang="ts">
  import { untrack } from "svelte";
  import { useAsyncOptions } from "@ui-sdk/svelte/async-options";
  import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/svelte/avatar";
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxItemIndicator,
    ComboboxList,
    ComboboxStatus,
    ComboboxTrigger,
  } from "@ui-sdk/svelte/combobox";
  import { DateInput } from "@ui-sdk/svelte/date-input";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel, FieldError } from "@ui-sdk/svelte/field";
  import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/svelte/number-input";
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "@ui-sdk/svelte/select";
  import {
    SegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from "@ui-sdk/svelte/segmented-control";
  import { Textarea } from "@ui-sdk/svelte/textarea";
  import { TimeInput } from "@ui-sdk/svelte/time-input";
  import {
    createTokenInputController,
    TokenInput,
    TokenInputEditor,
    TokenInputToken,
    TokenInputTokenRemove,
    type TokenInputValue,
  } from "@ui-sdk/svelte/token-input";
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

  function tagSegments(tags: string[]): TokenInputValue {
    return tags.map((tag) => ({ type: "tag", value: tag, label: tag }));
  }

  function tagsFrom(value: TokenInputValue): string[] {
    const tags = value.flatMap((segment) =>
      typeof segment === "string" ? segment.split(",") : [segment.value],
    );
    return [...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag !== ""))];
  }

  const tagField = createTokenInputController();
  let tagValue = $state<TokenInputValue>(untrack(() => tagSegments(trade?.tags ?? [])));
  let saving = $state(false);
  let error = $state<string | null>(null);
  let open = $state(true);
  let confirmDelete = $state(false);

  const SIDES: { value: FillSide; label: string }[] = [
    { value: "buy", label: "Buy" },
    { value: "sell", label: "Sell" },
  ];

  const api = () => window.atlasJournal;
  const warning = $derived(stopSideWarning(draft));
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
      executionIds: [],
    };
  }

  function fillDate(at: number): string {
    return toIstInputValue(at).slice(0, 10);
  }

  function fillTime(at: number): string {
    return toIstInputValue(at).slice(11, 16);
  }

  function symbolKey(exchange: string, tradingSymbol: string): string {
    return `${exchange}:${tradingSymbol}`;
  }

  function shortSymbol(item: SearchSymbolResultItem): string {
    return item.Ticker_t ?? item.Sym_t ?? item.symbol.replace(/[-.](EQ|BE|SM|ST|BZ)$/i, "");
  }

  const symbolSearch = useAsyncOptions(
    async (query: string) => {
      const symbols = window.atlasSymbols;
      if (!symbols) throw new Error("Symbols API is not available.");
      return (await symbols.search(query)).slice(0, 30);
    },
    { debounce: 250, minLength: 1 },
  );

  let symbolQuery = $state("");

  let symbolChoices = $derived.by(() => {
    const choices = symbolSearch.state.items.map((item) => ({
      value: symbolKey(item.exchange ?? draft.symbol.exchange, shortSymbol(item)),
      label: shortSymbol(item),
      exchange: item.exchange ?? draft.symbol.exchange,
      tradingSymbol: shortSymbol(item),
      description: item.name ?? item.full_name ?? item.symbol,
      logo: item.logo_urls?.[0] ?? null,
    }));

    const current = symbolKey(draft.symbol.exchange, draft.symbol.tradingSymbol);
    if (
      draft.symbol.tradingSymbol &&
      !symbolQuery.trim() &&
      !choices.some((choice) => choice.value === current)
    ) {
      choices.unshift({
        value: current,
        label: draft.symbol.tradingSymbol,
        exchange: draft.symbol.exchange,
        tradingSymbol: draft.symbol.tradingSymbol,
        description: "",
        logo: null,
      });
    }
    return choices;
  });

  let selectedSymbol = $derived(
    draft.symbol.tradingSymbol
      ? symbolKey(draft.symbol.exchange, draft.symbol.tradingSymbol)
      : null,
  );

  function chooseSymbol(value: string | null): void {
    if (!value) return;
    const choice = symbolChoices.find((entry) => entry.value === value);
    if (!choice) return;
    draft = {
      ...draft,
      symbol: { exchange: choice.exchange, tradingSymbol: choice.tradingSymbol },
    };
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
      tags: tagsFrom(tagValue),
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

<Dialog
  bind:open
  modal
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <DialogBackdrop />
  <DialogContent aria-label={editing ? "Edit trade" : "New trade"}>
    <div class="atlas-dialog-title-row">
      <DialogTitle>{editing ? "Edit trade" : "New trade"}</DialogTitle>
      <DialogClose aria-label="Close">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="m4 4 8 8M12 4l-8 8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
          ></path>
        </svg>
      </DialogClose>
    </div>

    <div class="atlas-dialog-body">
      <Field>
        <FieldLabel>Symbol</FieldLabel>
        <Combobox
          items={symbolChoices}
          filter={false}
          status={symbolSearch.state.status}
          value={selectedSymbol}
          onValueChange={(value) => chooseSymbol(value)}
          onQueryChange={(query) => {
            symbolQuery = query;
            symbolSearch.setQuery(query);
          }}
        >
          <div class="atlas-journal__symbol-combobox">
            <ComboboxInput
              class="atlas-journal__symbol-input"
              placeholder="Search symbol"
              aria-label="Symbol"
            />
            <ComboboxTrigger aria-label="Show symbols">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M3 6l5 5 5-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
            </ComboboxTrigger>
          </div>
          <ComboboxContent>
            <ComboboxStatus>
              {#snippet children(state)}
                {state.status === "error"
                  ? "Could not search symbols."
                  : state.loading
                    ? "Searching…"
                    : `${state.count} symbols`}
              {/snippet}
            </ComboboxStatus>
            <ComboboxEmpty>No symbols match.</ComboboxEmpty>
            <ComboboxList>
              {#each symbolChoices as item (item.value)}
                <ComboboxItem value={item.value} label={item.label}>
                  <span class="atlas-journal__result">
                    <Avatar class="atlas-add-symbol__avatar">
                      {#if item.logo}
                        <AvatarImage src={item.logo} alt="" loading="lazy" />
                      {/if}
                      <AvatarFallback aria-hidden="true">
                        {(Array.from(item.description || item.label)[0] ?? "?").toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span class="atlas-journal__result-text">
                      <span class="atlas-journal__result-name">{item.label}</span>
                      <span class="atlas-journal__result-meta">
                        {item.exchange}
                        {item.description ? ` · ${item.description}` : ""}
                      </span>
                    </span>
                  </span>
                  <ComboboxItemIndicator>
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path
                        d="M3.5 8.5l3 3 6-7"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      ></path>
                    </svg>
                  </ComboboxItemIndicator>
                </ComboboxItem>
              {/each}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </Field>

      <Field>
        <FieldLabel>Direction</FieldLabel>
        <SegmentedControl
          value={draft.direction}
          onValueChange={(value) => setDirection(value as Direction)}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="long">Long</SegmentedControlItem>
          <SegmentedControlItem value="short">Short</SegmentedControlItem>
        </SegmentedControl>
      </Field>

      <Field>
        <FieldLabel>Executions</FieldLabel>
        <div class="atlas-journal__fills">
          {#each draft.fills as fill (fill.id)}
            <div class="atlas-journal__fill-row">
              <Select
                items={SIDES}
                value={fill.side}
                onValueChange={(value) => {
                  if (value) patchFill(fill.id, { side: value as FillSide });
                }}
              >
                <SelectTrigger class="atlas-journal__fill-side-trigger" aria-label="Side">
                  <SelectValue />
                  <svg viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M3 4.5 6 7.5 9 4.5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    ></path>
                  </svg>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="buy">Buy</SelectItem>
                  <SelectItem value="sell">Sell</SelectItem>
                </SelectContent>
              </Select>
              <NumberInput
                class="atlas-journal__number"
                value={fill.quantity}
                min={0}
                step={0.01}
                onValueChange={(value) => patchFill(fill.id, { quantity: value ?? 0 })}
              >
                <NumberInputGroup class="atlas-journal__number-group">
                  <NumberInputControl class="atlas-journal__number-control" aria-label="Quantity" />
                </NumberInputGroup>
              </NumberInput>
              <NumberInput
                class="atlas-journal__number"
                value={fill.price}
                min={0}
                step={0.01}
                onValueChange={(value) => patchFill(fill.id, { price: value ?? 0 })}
              >
                <NumberInputGroup class="atlas-journal__number-group">
                  <NumberInputControl class="atlas-journal__number-control" aria-label="Price" />
                </NumberInputGroup>
              </NumberInput>
              <Button
                class="atlas-journal__fill-remove"
                aria-label="Remove execution"
                onclick={() => removeFill(fill.id)}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="m4 4 8 8M12 4l-8 8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                  ></path>
                </svg>
              </Button>
              <div class="atlas-journal__fill-time">
                <DateInput
                  class="atlas-journal__fill-date"
                  aria-label="Execution date"
                  value={fillDate(fill.at)}
                  onValueChange={(value) => {
                    if (!value) return;
                    const at = fromIstInputValue(`${value}T${fillTime(fill.at)}`);
                    if (at !== null) patchFill(fill.id, { at });
                  }}
                />
                <TimeInput
                  class="atlas-journal__fill-time-input"
                  hourCycle={24}
                  aria-label="Execution time"
                  value={fillTime(fill.at)}
                  onValueChange={(value) => {
                    if (!value) return;
                    const at = fromIstInputValue(`${fillDate(fill.at)}T${value}`);
                    if (at !== null) patchFill(fill.id, { at });
                  }}
                />
              </div>
            </div>
          {/each}
        </div>
        <Button class="atlas-journal__add-fill" onclick={addFill}>Add execution</Button>
      </Field>

      <div class="atlas-journal__field-row">
        <Field>
          <FieldLabel>Stop loss</FieldLabel>
          <NumberInput
            class="atlas-journal__number"
            bind:value={draft.stopLoss}
            min={0}
            step={0.01}
          >
            <NumberInputGroup class="atlas-journal__number-group">
              <NumberInputControl class="atlas-journal__number-control" />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Field>
          <FieldLabel>Target</FieldLabel>
          <NumberInput class="atlas-journal__number" bind:value={draft.target} min={0} step={0.01}>
            <NumberInputGroup class="atlas-journal__number-group">
              <NumberInputControl class="atlas-journal__number-control" />
            </NumberInputGroup>
          </NumberInput>
        </Field>
      </div>

      <Field>
        <FieldLabel>Tags</FieldLabel>
        <TokenInput
          controller={tagField}
          value={tagValue}
          onValueChange={(next) => (tagValue = next)}
          onSubmit={(value) => {
            tagValue = tagSegments(tagsFrom(value));
          }}
        >
          {#snippet token(token)}
            <TokenInputToken>
              {token.label}
              <TokenInputTokenRemove aria-label={`Remove ${token.label}`}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="m4 4 8 8M12 4l-8 8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                  ></path>
                </svg>
              </TokenInputTokenRemove>
            </TokenInputToken>
          {/snippet}
          <TokenInputEditor
            class="atlas-journal__tags"
            placeholder="Type a tag, then press Enter"
          />
        </TokenInput>
      </Field>

      <Field>
        <FieldLabel>Notes</FieldLabel>
        <Textarea
          rows={3}
          placeholder="What did you see? What would you change?"
          value={draft.notes}
          oninput={(event) => (draft = { ...draft, notes: event.currentTarget.value })}
        />
      </Field>

      {#if warning}
        <p class="atlas-journal__dialog-warning">{warning}</p>
      {/if}
      {#if error}
        <FieldError match>{error}</FieldError>
      {/if}

      <div class="atlas-dialog-actions">
        {#if editing}
          {#if confirmDelete}
            <Button data-variant="destructive" disabled={saving} onclick={() => void remove()}>
              Confirm delete
            </Button>
            <Button onclick={() => (confirmDelete = false)}>Cancel</Button>
          {:else}
            <Button onclick={() => (confirmDelete = true)}>Delete</Button>
          {/if}
        {/if}
        <span class="atlas-journal__spacer"></span>
        <Button onclick={() => (open = false)}>Cancel</Button>
        <Button data-variant="solid" disabled={saving} onclick={() => void save()}>
          {saving ? "Saving…" : editing ? "Save trade" : "Add trade"}
        </Button>
      </div>
    </div>
  </DialogContent>
</Dialog>
