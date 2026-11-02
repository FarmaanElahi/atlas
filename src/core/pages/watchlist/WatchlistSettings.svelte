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

  <label class="atlas-watchlist__setting">
    <input
      type="checkbox"
      checked={settings.showQuotes}
      onchange={(event) => onChange({ showQuotes: event.currentTarget.checked })}
    />
    <span>Show quote columns</span>
  </label>
</div>
