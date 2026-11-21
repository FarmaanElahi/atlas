<script lang="ts">
  import { onMount } from "svelte";
  import { BACKUP_SETTINGS_KEY, BACKUP_STATE_KEY } from "@atlas/core/lib/backup/bundle";
  import type {
    BackupEntry,
    BackupFile,
    BackupSchedule,
    BackupStatus,
  } from "@atlas/core/lib/backup/types";

  let status = $state<BackupStatus | null>(null);
  let entries = $state<BackupEntry[]>([]);
  let busy = $state<"idle" | "load" | "connect" | "backup" | "restore" | "erase">("idle");
  let error = $state<string | null>(null);
  let pendingRestore = $state<string | null>(null);
  let confirmErase = $state(false);
  let pendingImport = $state<BackupFile | null>(null);
  let importName = $state("");
  let fileMessage = $state<string | null>(null);

  const api = () => window.atlasBackup;

  async function refresh(): Promise<void> {
    const backup = api();
    if (!backup) {
      error = "Backup API is not available.";
      return;
    }

    try {
      const next = await backup.status();
      status = next;
      entries = next.connected ? await backup.list() : [];
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  onMount(() => {
    void refresh();
    const unsubscribe = window.atlasStorage?.subscribe((changes) => {
      if (changes[BACKUP_STATE_KEY] || changes[BACKUP_SETTINGS_KEY]) void refresh();
    });
    return () => unsubscribe?.();
  });

  async function run(
    kind: "connect" | "backup" | "restore" | "erase",
    action: () => Promise<void>,
  ): Promise<void> {
    busy = kind;
    error = null;
    try {
      await action();
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = "idle";
    }
  }

  async function connect(): Promise<void> {
    const backup = api();
    if (!backup) return;
    await run("connect", async () => {
      status = await backup.connect();
    });
  }

  async function backupNow(): Promise<void> {
    const backup = api();
    if (!backup) return;
    await run("backup", () => backup.backupNow());
  }

  async function restore(id: string): Promise<void> {
    const backup = api();
    if (!backup) return;
    await run("restore", async () => {
      await backup.restore(id);
      pendingRestore = null;
      window.dispatchEvent(new Event("atlas:backup:restored"));
    });
  }

  async function setSchedule(schedule: BackupSchedule): Promise<void> {
    const backup = api();
    if (!backup || status?.schedule === schedule) return;
    busy = "load";
    error = null;
    try {
      await backup.setSchedule(schedule);
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = "idle";
    }
  }

  async function exportFile(): Promise<void> {
    const backup = api();
    if (!backup) return;

    busy = "load";
    error = null;
    fileMessage = null;
    try {
      const file = await backup.exportBundle();
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `atlas-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      requestAnimationFrame(() => URL.revokeObjectURL(url));
      fileMessage = `Exported ${Object.keys(file.keys).length} keys.`;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = "idle";
    }
  }

  async function chooseImport(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      const parsed: unknown = JSON.parse(await file.text());
      pendingImport = parsed as BackupFile;
      importName = file.name;
      fileMessage = null;
      error = null;
    } catch {
      error = "That file is not valid JSON.";
    }
  }

  async function confirmImport(): Promise<void> {
    const backup = api();
    if (!backup || !pendingImport) return;

    const name = importName;
    // A state proxy cannot cross the page bridge; snapshot before sending.
    const file = $state.snapshot(pendingImport);
    busy = "load";
    error = null;
    try {
      await backup.importBundle(file);
      pendingImport = null;
      fileMessage = `Imported ${name}.`;
      window.dispatchEvent(new Event("atlas:backup:restored"));
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = "idle";
    }
  }

  async function eraseCloud(): Promise<void> {
    const backup = api();
    if (!backup) return;
    await run("erase", async () => {
      await backup.eraseCloud();
      confirmErase = false;
      entries = [];
    });
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
</script>

<div class="atlas-page atlas-backup">
  <header class="atlas-watchlist__header">
    <span class="atlas-backup__title">Backup</span>
  </header>

  <div class="atlas-backup__body">
    {#if !status}
      <p class="atlas-backup__note">Loading…</p>
    {:else if !status.connected}
      <p class="atlas-backup__note">
        Back up every Atlas key to your Google Drive. The data stays in this browser; Drive holds a
        copy that can be restored later.
      </p>
      <button
        class="atlas-backup__button"
        type="button"
        disabled={busy !== "idle"}
        onclick={() => void connect()}
      >
        {busy === "connect" ? "Connecting…" : "Connect Google Drive"}
      </button>
    {:else}
      <div class="atlas-backup__rows">
        <div class="atlas-backup__row">
          <span>Status</span>
          <span>{busy === "backup" ? "Backing up…" : status.state}</span>
        </div>
        <div class="atlas-backup__row">
          <span>Last backup</span>
          <span
            >{status.lastBackupAt ? new Date(status.lastBackupAt).toLocaleString() : "never"}</span
          >
        </div>
        <div class="atlas-backup__row">
          <span>Next due</span>
          <span
            >{status.nextDueAt ? new Date(status.nextDueAt).toLocaleString() : "manual only"}</span
          >
        </div>
      </div>

      <div class="atlas-backup__actions">
        <button
          class="atlas-backup__button"
          type="button"
          disabled={busy !== "idle"}
          onclick={() => void backupNow()}
        >
          {busy === "backup" ? "Backing up…" : "Back up now"}
        </button>
        <button
          class="atlas-backup__link"
          type="button"
          disabled={busy !== "idle"}
          onclick={() =>
            void run("connect", async () => {
              const backup = api();
              if (backup) await backup.disconnect();
            })}
        >
          Disconnect
        </button>
      </div>

      <div class="atlas-backup__schedule">
        <span>Schedule</span>
        <button
          class="atlas-backup__chip"
          class:is-active={status.schedule === "daily"}
          type="button"
          onclick={() => void setSchedule("daily")}
        >
          Daily
        </button>
        <button
          class="atlas-backup__chip"
          class:is-active={status.schedule === "manual"}
          type="button"
          onclick={() => void setSchedule("manual")}
        >
          Manual
        </button>
      </div>

      <div class="atlas-backup__section">Backups</div>
      {#if entries.length === 0}
        <p class="atlas-backup__note">No backups yet.</p>
      {:else}
        <div class="atlas-backup__list">
          {#each entries as entry (entry.id)}
            <div class="atlas-backup__entry">
              <div class="atlas-backup__entry-main">
                <span>{new Date(entry.createdAt).toLocaleString()}</span>
                <span class="atlas-backup__meta">{entry.kind} · {formatBytes(entry.bytes)}</span>
              </div>
              <button
                class="atlas-backup__link"
                type="button"
                disabled={busy !== "idle"}
                onclick={() => (pendingRestore = entry.id)}
              >
                Restore
              </button>
            </div>
            {#if pendingRestore === entry.id}
              <div class="atlas-backup__confirm">
                <span>Replace all current Atlas data with this backup?</span>
                <div class="atlas-backup__confirm-actions">
                  <button
                    class="atlas-backup__button"
                    type="button"
                    disabled={busy !== "idle"}
                    onclick={() => void restore(entry.id)}
                  >
                    {busy === "restore" ? "Restoring…" : "Restore"}
                  </button>
                  <button
                    class="atlas-backup__link"
                    type="button"
                    onclick={() => (pendingRestore = null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            {/if}
          {/each}
        </div>
      {/if}

      <div class="atlas-backup__section">Danger</div>
      {#if confirmErase}
        <div class="atlas-backup__confirm">
          <span>Delete every Atlas backup from Drive and disconnect?</span>
          <div class="atlas-backup__confirm-actions">
            <button
              class="atlas-backup__button atlas-backup__button--danger"
              type="button"
              disabled={busy !== "idle"}
              onclick={() => void eraseCloud()}
            >
              {busy === "erase" ? "Erasing…" : "Erase cloud"}
            </button>
            <button class="atlas-backup__link" type="button" onclick={() => (confirmErase = false)}>
              Cancel
            </button>
          </div>
        </div>
      {:else}
        <button
          class="atlas-backup__link atlas-backup__link--danger"
          type="button"
          disabled={busy !== "idle"}
          onclick={() => (confirmErase = true)}
        >
          Erase cloud backup
        </button>
      {/if}
    {/if}

    <div class="atlas-backup__section">Local file</div>
    <div class="atlas-backup__file-actions">
      <button
        class="atlas-backup__button"
        type="button"
        disabled={busy !== "idle"}
        onclick={() => void exportFile()}
      >
        Export JSON
      </button>
      <label
        class="atlas-backup__button atlas-backup__file-button"
        class:is-disabled={busy !== "idle"}
      >
        Import JSON
        <input
          class="atlas-backup__file-input"
          type="file"
          accept=".json,application/json"
          onchange={(event) => void chooseImport(event)}
        />
      </label>
    </div>
    {#if pendingImport}
      <div class="atlas-backup__confirm">
        <span>Import {importName}? This replaces the current Atlas data.</span>
        <div class="atlas-backup__confirm-actions">
          <button
            class="atlas-backup__button"
            type="button"
            disabled={busy !== "idle"}
            onclick={() => void confirmImport()}
          >
            {busy === "load" ? "Importing…" : "Import"}
          </button>
          <button class="atlas-backup__link" type="button" onclick={() => (pendingImport = null)}>
            Cancel
          </button>
        </div>
      </div>
    {/if}
    {#if fileMessage}
      <p class="atlas-backup__note">{fileMessage}</p>
    {/if}

    {#if status?.lastError}
      <div class="atlas-backup__error">{status.lastError}</div>
    {/if}
    {#if error}
      <div class="atlas-backup__error">{error}</div>
    {/if}
  </div>
</div>
