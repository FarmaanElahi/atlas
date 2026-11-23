<script lang="ts">
  import { onMount } from "svelte";
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel, FieldError } from "@ui-sdk/svelte/field";
  import { Input } from "@ui-sdk/svelte/input";
  import { Select, SelectContent, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
  import type { CapitalEntry, CapitalEventType } from "@atlas/core/lib/journal/capital";
  import type { CapitalSummary } from "@atlas/core/lib/journal/performance";
  import type { BrokerAccount } from "@atlas/core/lib/journal/types";
  import { brokerName } from "@atlas/core/lib/journal/brokers";
  import {
    formatMoney,
    formatSignedMoney,
    formatSignedPercent,
    fromIstInputValue,
    toIstInputValue,
    toneOf,
  } from "./format";

  interface Props {
    accounts: BrokerAccount[];
    privacy: boolean;
    onClose: () => void;
    onChanged: () => Promise<void> | void;
    onAddAccount: () => void;
  }

  let { accounts, privacy, onClose, onChanged, onAddAccount }: Props = $props();

  let entries = $state<CapitalEntry[]>([]);
  let summary = $state<CapitalSummary | null>(null);
  let status = $state<"loading" | "ready" | "error">("loading");
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let busy = $state(false);
  let deleting = $state<string | null>(null);

  let eventType = $state<CapitalEventType>("initial_balance");
  let amount = $state("");
  let date = $state(toIstInputValue(Date.now()).slice(0, 10));
  let accountId = $state("");
  let notes = $state("");

  let open = $state(true);

  const canSetInitial = $derived(entries.length === 0);
  const canAddCapital = $derived(accounts.length > 0);
  const eventTypeItems = $derived([
    ...(canSetInitial ? [{ value: "initial_balance", label: "Initial starting balance" }] : []),
    { value: "deposit", label: "Deposit (+)" },
    { value: "withdrawal", label: "Withdrawal (-)" },
    { value: "charges", label: "Charges / fees (-)" },
    { value: "carried_forward_pnl", label: "Carried-forward P&L (loss − / profit +)" },
  ]);
  const accountItems = $derived(
    accounts.map((account) => ({
      value: account.id,
      label: `${account.label} (${brokerName(account.broker)})`,
    })),
  );

  // Keep the selection valid when an account is added or a journal is switched.
  $effect(() => {
    if (accounts.length === 0) {
      if (accountId !== "") accountId = "";
      return;
    }
    if (!accounts.some((account) => account.id === accountId)) {
      accountId = accounts[0]?.id ?? "";
    }
  });

  onMount(() => {
    void load();
  });

  async function load(): Promise<void> {
    const api = window.atlasJournal;
    if (!api) {
      status = "error";
      error = "Journal API is not available.";
      return;
    }

    try {
      const [list, performance] = await Promise.all([api.listCapital(), api.performance()]);
      entries = list;
      summary = performance;
      eventType = list.length === 0 ? "initial_balance" : "deposit";
      status = "ready";
      error = null;
    } catch (cause) {
      status = "error";
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  function accountName(id: string): string {
    if (id === "") return "Unassigned";
    const account = accounts.find((item) => item.id === id);
    return account ? `${account.label} (${brokerName(account.broker)})` : "Unknown account";
  }

  function eventLabel(entry: CapitalEntry): string {
    switch (entry.eventType) {
      case "initial_balance":
        return "Initial balance";
      case "deposit":
        return "Deposit (+)";
      case "withdrawal":
        return "Withdrawal (-)";
      case "charges":
        return "Charges / fees (-)";
      case "carried_forward_pnl":
        return entry.amount < 0 ? "CF loss (-)" : "CF profit (+)";
    }
  }

  function eventTone(entry: CapitalEntry): string {
    switch (entry.eventType) {
      case "initial_balance":
        return "initial";
      case "deposit":
        return "deposit";
      case "withdrawal":
        return "withdrawal";
      case "charges":
        return "charges";
      case "carried_forward_pnl":
        return entry.amount < 0 ? "loss" : "deposit";
    }
  }

  function entryAmount(entry: CapitalEntry): string {
    return entry.eventType === "carried_forward_pnl"
      ? formatSignedMoney(entry.amount)
      : formatMoney(entry.amount);
  }

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const api = window.atlasJournal;
    if (!api || busy) return;

    const value = Number(amount);
    const at = fromIstInputValue(`${date}T00:00`);
    error = null;
    notice = null;

    if (!Number.isFinite(value)) {
      error = "Enter a valid amount.";
      return;
    }
    if (eventType === "carried_forward_pnl" ? value === 0 : value <= 0) {
      error =
        eventType === "carried_forward_pnl"
          ? "Carried-forward P&L cannot be zero."
          : "Enter an amount greater than zero.";
      return;
    }
    if (at === null) {
      error = "Choose a valid date.";
      return;
    }
    if (accountId === "") {
      error = "Add a broker account before recording capital.";
      return;
    }
    if (eventType === "withdrawal" && summary && value > summary.allTime.currentCapital) {
      error = "The withdrawal is larger than current equity.";
      return;
    }
    if (eventType === "charges" && summary && value > summary.allTime.currentCapital) {
      error = "The charge is larger than current equity.";
      return;
    }

    busy = true;
    try {
      await api.addCapital({
        eventType,
        amount: value,
        at,
        notes,
        accountId,
      });
      amount = "";
      notes = "";
      notice = "Capital entry recorded.";
      await load();
      await onChanged();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = false;
    }
  }

  async function remove(entry: CapitalEntry): Promise<void> {
    const api = window.atlasJournal;
    if (!api || busy) return;

    if (deleting !== entry.id) {
      deleting = entry.id;
      return;
    }

    busy = true;
    error = null;
    notice = null;
    try {
      await api.deleteCapital(entry.id);
      deleting = null;
      notice = "Capital entry deleted.";
      await load();
      await onChanged();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = false;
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
  <DialogContent aria-label="Capital Ledger & Portfolio Sizing" class="atlas-capital">
    <div class="atlas-dialog-title-row">
      <div class="atlas-capital__heading">
        <span class="atlas-capital__icon" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path
              d="M2.5 4.5h9a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-9a2 2 0 0 1-2-2v-7a1 1 0 0 1 1-1h8"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
            <path
              d="M9.5 8.25h4v2.5h-4a1.25 1.25 0 0 1 0-2.5Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
              stroke-linejoin="round"
            ></path>
          </svg>
        </span>
        <div>
          <DialogTitle>Capital Ledger &amp; Portfolio Sizing</DialogTitle>
          <DialogDescription>
            Starting capital, deposits, withdrawals, and charges for true NAV returns.
          </DialogDescription>
        </div>
      </div>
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

    <div class="atlas-dialog-body atlas-capital__body">
      {#if status === "error"}
        <FieldError match>{error ?? "Could not load capital."}</FieldError>
        <div class="atlas-dialog-actions">
          <Button onclick={() => void load()}>Try again</Button>
        </div>
      {:else if status === "loading"}
        <p class="atlas-journal__dialog-note">Loading capital ledger…</p>
      {:else}
        {#if summary}
          <div class="atlas-capital__cards">
            <div class="atlas-capital__card">
              <span class="atlas-capital__card-label">Starting capital</span>
              <span class="atlas-capital__card-value">
                {privacy ? "***" : formatMoney(summary.allTime.startingCapital)}
              </span>
            </div>
            <div class="atlas-capital__card">
              <span class="atlas-capital__card-label">Net inflows</span>
              <span
                class="atlas-capital__card-value"
                data-tone={toneOf(summary.allTime.netInflows)}
              >
                {privacy ? "***" : formatSignedMoney(summary.allTime.netInflows)}
              </span>
            </div>
            <div class="atlas-capital__card">
              <span class="atlas-capital__card-label">Carried-forward P&amp;L</span>
              <span
                class="atlas-capital__card-value"
                data-tone={toneOf(summary.allTime.carriedForwardPnl)}
              >
                {privacy ? "***" : formatSignedMoney(summary.allTime.carriedForwardPnl)}
              </span>
            </div>
            <div class="atlas-capital__card">
              <span class="atlas-capital__card-label">Total charges</span>
              <span class="atlas-capital__card-value">
                {privacy ? "***" : formatMoney(summary.allTime.totalCharges)}
              </span>
            </div>
            <div class="atlas-capital__card is-primary">
              <span class="atlas-capital__card-label">Current equity</span>
              <span class="atlas-capital__card-value">
                {privacy ? "***" : formatMoney(summary.allTime.currentCapital)}
              </span>
            </div>
          </div>

          <div class="atlas-capital__nav">
            <span>NAV <strong>{summary.allTime.nav.toFixed(2)}</strong></span>
            <span data-tone={toneOf(summary.allTime.returnPct)}>
              {formatSignedPercent(summary.allTime.returnPct)} TWR
            </span>
            <span
              data-tone={summary.allTime.xirrPct === null
                ? "flat"
                : toneOf(summary.allTime.xirrPct)}
            >
              {summary.allTime.xirrPct === null
                ? "XIRR —"
                : `XIRR ${formatSignedPercent(summary.allTime.xirrPct)}`}
            </span>
            <span>Max drawdown {summary.allTime.maxDrawdownPct.toFixed(1)}%</span>
          </div>
        {/if}

        {#if canAddCapital}
          <form class="atlas-capital__form" onsubmit={(event) => void submit(event)}>
            <h3 class="atlas-capital__form-title">Record capital entry</h3>

            <div class="atlas-capital__grid">
              <Field>
                <FieldLabel>Event type</FieldLabel>
                <Select
                  items={eventTypeItems}
                  value={eventType}
                  onValueChange={(value) => (eventType = value as CapitalEventType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent />
                </Select>
              </Field>

              <Field>
                <FieldLabel>
                  {eventType === "carried_forward_pnl" ? "P&L amount (₹)" : "Amount (₹)"}
                </FieldLabel>
                <Input
                  type="number"
                  step="any"
                  placeholder={eventType === "carried_forward_pnl" ? "e.g. -135000" : "e.g. 500000"}
                  bind:value={amount}
                  required
                />
                {#if eventType === "carried_forward_pnl"}
                  <span class="atlas-journal__field-hint">Use a minus sign for a past loss.</span>
                {/if}
              </Field>

              <Field>
                <FieldLabel>Date</FieldLabel>
                <Input
                  type="date"
                  max={toIstInputValue(Date.now()).slice(0, 10)}
                  bind:value={date}
                  required
                />
              </Field>

              <Field>
                <FieldLabel>Account</FieldLabel>
                <Select
                  items={accountItems}
                  value={accountId}
                  onValueChange={(value) => (accountId = String(value))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent />
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel>Notes (optional)</FieldLabel>
              <Input
                type="text"
                placeholder="e.g. March 2026 Zerodha console STT and brokerage"
                bind:value={notes}
              />
            </Field>

            {#if error}
              <FieldError match>{error}</FieldError>
            {/if}
            {#if notice}
              <p class="atlas-capital__notice" role="status">{notice}</p>
            {/if}

            <div class="atlas-dialog-actions">
              <Button data-variant="solid" type="submit" disabled={busy}>
                {busy ? "Adding…" : "Add entry"}
              </Button>
            </div>
          </form>
        {:else}
          <div class="atlas-capital__form atlas-capital__account-needed">
            <h3 class="atlas-capital__form-title">Account required</h3>
            <p class="atlas-journal__dialog-note">
              Add a broker account first. The same account is used for execution imports and capital
              entries.
            </p>
            <div class="atlas-dialog-actions">
              <Button data-variant="solid" onclick={onAddAccount}>Add account</Button>
            </div>
          </div>
        {/if}

        <div class="atlas-capital__history">
          <div class="atlas-capital__history-head">
            <h3 class="atlas-capital__form-title">Capital ledger history</h3>
            <span class="atlas-capital__count">
              {entries.length}
              {entries.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          {#if entries.length === 0}
            <p class="atlas-capital__empty">
              No capital events yet. Add your starting balance to begin NAV tracking.
            </p>
          {:else}
            <div class="atlas-capital__entries">
              {#each entries as entry (entry.id)}
                <div class="atlas-capital__entry">
                  <div class="atlas-capital__entry-main">
                    <span class="atlas-capital__badge" data-kind={eventTone(entry)}>
                      {eventLabel(entry)}
                    </span>
                    <span
                      class="atlas-capital__entry-amount"
                      data-tone={privacy
                        ? "flat"
                        : entry.eventType === "carried_forward_pnl"
                          ? toneOf(entry.amount)
                          : "flat"}
                    >
                      {privacy ? "***" : entryAmount(entry)}
                    </span>
                  </div>
                  <div class="atlas-capital__entry-meta">
                    <span>{toIstInputValue(entry.at).slice(0, 10)}</span>
                    <span>{accountName(entry.accountId)}</span>
                    {#if entry.notes !== ""}
                      <span class="atlas-capital__entry-notes">{entry.notes}</span>
                    {/if}
                    <Button
                      class="atlas-capital__delete"
                      data-confirm={deleting === entry.id ? "" : undefined}
                      disabled={busy}
                      onclick={() => void remove(entry)}
                      onblur={() => {
                        if (deleting === entry.id) deleting = null;
                      }}
                    >
                      {deleting === entry.id ? "Confirm delete" : "Delete"}
                    </Button>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </DialogContent>
</Dialog>
