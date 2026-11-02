<script lang="ts">
  import type { WatchlistSettings } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    settings: WatchlistSettings;
    onChange: (patch: Partial<WatchlistSettings>) => void;
    onClose: () => void;
  }

  let { settings, onChange, onClose }: Props = $props();
</script>

<div class="atlas-watchlist__panel" role="dialog" aria-label="Watchlist settings">
  <div class="atlas-watchlist__panel-header">
    <span>Watchlist settings</span>
    <button
      class="atlas-watchlist__panel-close"
      type="button"
      aria-label="Close settings"
      onclick={onClose}
    >
      ×
    </button>
  </div>

  <label class="atlas-watchlist__setting">
    <input
      type="checkbox"
      checked={settings.showLogos}
      onchange={(event) => onChange({ showLogos: event.currentTarget.checked })}
    />
    <span>Show logos</span>
  </label>

  <p class="atlas-watchlist__panel-state">
    Column visibility is available from the more actions menu.
  </p>
</div>
