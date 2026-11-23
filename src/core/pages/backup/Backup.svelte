<script lang="ts">
  import { onMount } from "svelte";
  import { confirm } from "@ui-sdk/svelte/alert-dialog";
  import { Button } from "@ui-sdk/svelte/button";
  import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/svelte/file-input";
  import { OverlayHost } from "@ui-sdk/svelte/overlays";
  import {
    SegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from "@ui-sdk/svelte/segmented-control";
  import { Toast, ToastRegion, ToastTitle, toast } from "@ui-sdk/svelte/toast";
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

  async function restore(entry: BackupEntry): Promise<void> {
    const backup = api();
    if (!backup) return;

    const agreed = await confirm({
      title: "Restore this backup?",
      description: `Replace all current Atlas data with the backup from ${new Date(
        entry.createdAt,
      ).toLocaleString()}.`,
      confirmLabel: "Restore",
    });
    if (!agreed) return;

    await run("restore", async () => {
      await backup.restore(entry.id);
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
      toast("Export ready", { description: `${Object.keys(file.keys).length} keys.` });
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = "idle";
    }
  }

  async function stageImport(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;

    let parsed: BackupFile;
    try {
      parsed = JSON.parse(await file.text()) as BackupFile;
    } catch {
      error = "That file is not valid JSON.";
      return;
    }

    const agreed = await confirm({
      title: `Import ${file.name}?`,
      description: "This replaces the current Atlas data.",
      confirmLabel: "Import",
    });
    if (!agreed) return;

    const backup = api();
    if (!backup) return;

    busy = "load";
    error = null;
    // A state proxy cannot cross the page bridge; snapshot before sending.
    const snapshot = $state.snapshot(parsed);
    try {
      await backup.importBundle(snapshot);
      toast("Import complete", { description: file.name });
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

    const agreed = await confirm({
      title: "Erase every cloud backup?",
      description: "This deletes every Atlas backup from Drive and disconnects.",
      confirmLabel: "Erase cloud",
    });
    if (!agreed) return;

    await run("erase", async () => {
      await backup.eraseCloud();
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
  <header>
    <h1>Backup</h1>
  </header>

  <div class="atlas-backup__body">
    {#if !status}
      <p class="atlas-backup__note">Loading…</p>
    {:else if !status.connected}
      <p class="atlas-backup__note">
        Back up every Atlas key to your Google Drive. The data stays in this browser; Drive holds a
        copy that can be restored later.
      </p>
      <Button disabled={busy !== "idle"} onclick={() => void connect()}>
        {busy === "connect" ? "Connecting…" : "Connect Google Drive"}
      </Button>
    {:else}
      <dl class="atlas-backup__rows">
        <div class="atlas-backup__row">
          <dt>Status</dt>
          <dd>{busy === "backup" ? "Backing up…" : status.state}</dd>
        </div>
        <div class="atlas-backup__row">
          <dt>Last backup</dt>
          <dd>{status.lastBackupAt ? new Date(status.lastBackupAt).toLocaleString() : "never"}</dd>
        </div>
        <div class="atlas-backup__row">
          <dt>Next due</dt>
          <dd>
            {status.nextDueAt ? new Date(status.nextDueAt).toLocaleString() : "manual only"}
          </dd>
        </div>
      </dl>

      <div class="atlas-backup__actions">
        <Button disabled={busy !== "idle"} onclick={() => void backupNow()}>
          {busy === "backup" ? "Backing up…" : "Back up now"}
        </Button>
        <Button
          disabled={busy !== "idle"}
          onclick={() =>
            void run("connect", async () => {
              const backup = api();
              if (backup) await backup.disconnect();
            })}
        >
          Disconnect
        </Button>
      </div>

      <div class="atlas-backup__schedule">
        <span>Schedule</span>
        <SegmentedControl
          aria-label="Backup schedule"
          value={status.schedule}
          onValueChange={(value) => void setSchedule(value as BackupSchedule)}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="daily">Daily</SegmentedControlItem>
          <SegmentedControlItem value="manual">Manual</SegmentedControlItem>
        </SegmentedControl>
      </div>

      <section>
        <h2>Backups</h2>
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
                <Button disabled={busy !== "idle"} onclick={() => void restore(entry)}>
                  Restore
                </Button>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section>
        <h2>Danger</h2>
        <Button
          data-variant="destructive"
          disabled={busy !== "idle"}
          onclick={() => void eraseCloud()}
        >
          {busy === "erase" ? "Erasing…" : "Erase cloud backup"}
        </Button>
      </section>
    {/if}

    <section>
      <h2>Local file</h2>
      <div class="atlas-backup__file-actions">
        <Button disabled={busy !== "idle"} onclick={() => void exportFile()}>Export JSON</Button>
        <FileInput
          accept=".json,application/json"
          maxFiles={1}
          disabled={busy !== "idle"}
          onValueChange={(files) => void stageImport(files)}
        >
          <FileInputDropzone>
            <p>Drop a JSON backup here</p>
            <FileInputTrigger>Import JSON</FileInputTrigger>
          </FileInputDropzone>
        </FileInput>
      </div>
    </section>

    {#if error}
      <p class="atlas-backup__error" role="alert">{error}</p>
    {/if}
  </div>
</div>

<OverlayHost />
<ToastRegion>
  <Toast>
    <ToastTitle />
  </Toast>
</ToastRegion>
