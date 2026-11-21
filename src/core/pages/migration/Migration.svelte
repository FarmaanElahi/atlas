<script lang="ts">
  import { onMount } from "svelte";
  import {
    STORAGE_MIGRATION_KEY,
    type StorageMigrationMarker,
    type StorageMigrationReport,
  } from "@atlas/core/lib/storage/protocol";

  let status = $state<"idle" | "running" | "done" | "error">("idle");
  let report = $state<StorageMigrationReport | null>(null);
  let marker = $state<StorageMigrationMarker | null>(null);
  let error = $state<string | null>(null);

  async function readMarker(): Promise<void> {
    const storage = window.atlasStorage;
    if (!storage) return;
    marker =
      (await storage.get<StorageMigrationMarker>(STORAGE_MIGRATION_KEY, { area: "local" })) ?? null;
  }

  onMount(() => {
    void readMarker();
  });

  async function migrate(): Promise<void> {
    const storage = window.atlasStorage;
    if (!storage) {
      error = "Storage API is not available.";
      status = "error";
      return;
    }

    status = "running";
    error = null;
    report = null;

    try {
      report = await storage.migrate();
      status = "done";
      await readMarker();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
      status = "error";
    }
  }

  const skipped = $derived(report?.skipped ?? []);
  const hasCleanupWarning = $derived(skipped.includes("sync-cleanup"));
</script>

<div class="atlas-page atlas-migration">
  <header class="atlas-watchlist__header">
    <span class="atlas-migration__title">Migration</span>
  </header>

  <div class="atlas-migration__body">
    <p class="atlas-migration__note">
      Moves every <code>chrome.storage.sync</code> key and the indicator scripts into
      <code>chrome.storage.local</code>. Journal ledgers are already local. Every copy is verified
      before anything is removed; if verification fails, the app stays on sync.
    </p>

    {#if marker}
      <div class="atlas-migration__done">
        Moved to local on {new Date(marker.completedAt).toLocaleString()}.
        {#if marker.indicators}Indicators included.{/if}
      </div>
    {/if}

    <button
      class="atlas-migration__button"
      type="button"
      disabled={status === "running"}
      onclick={() => void migrate()}
    >
      {status === "running" ? "Migrating…" : marker ? "Run migration again" : "Migrate to local"}
    </button>

    {#if error}
      <div class="atlas-migration__error">{error}</div>
    {/if}

    {#if report}
      <div class="atlas-migration__report">
        <div class="atlas-migration__row">
          <span>Sync keys copied</span><span>{report.copied}</span>
        </div>
        <div class="atlas-migration__row">
          <span>Verified</span><span>{report.verified}</span>
        </div>
        <div class="atlas-migration__row">
          <span>Removed from sync</span><span>{report.removed}</span>
        </div>
        <div class="atlas-migration__row">
          <span>Indicators moved</span><span>{report.indicators ? "yes" : "no"}</span>
        </div>
        {#if skipped.length > 0}
          <div class="atlas-migration__row atlas-migration__row--warn">
            <span>Skipped</span><span>{skipped.join(", ")}</span>
          </div>
        {/if}
      </div>

      {#if hasCleanupWarning}
        <p class="atlas-migration__note">
          Local is now the source, but the sync copies could not be removed. They are stale and
          ignored; retrying is safe.
        </p>
      {:else if status === "done"}
        <p class="atlas-migration__note">
          Local is now the default area for every storage call. Remove this page once the move is
          verified on every device.
        </p>
      {/if}
    {/if}

    <p class="atlas-migration__note">
      Temporary page. It will be deleted together with the migration code after verification.
    </p>
  </div>
</div>
