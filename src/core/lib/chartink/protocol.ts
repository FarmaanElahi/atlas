export const CHARTINK_REQUEST = "atlas:chartink:request";
export const CHARTINK_RESPONSE = "atlas:chartink:response";
export const CHARTINK_RPC_TIMEOUT_MS = 60_000;
export const CHARTINK_REFRESH_MS = 60_000;

export const CHARTINK_SCANS_KEY = "atlas.chartink.v1.scans";
export const CHARTINK_ACTIVE_SCAN_KEY = "atlas.chartink.v1.activeScan";
export const CHARTINK_SHORTCUT_GROUPS_KEY = "atlas.chartink.v1.shortcutGroups";
export const CHARTINK_SHOW_ONLY_HALAL_KEY = "atlas.chartink.v1.showOnlyHalal";

export function chartInkBindingsKey(host: string): string {
  return `atlas.chartink.v1.shortcutBindings.${host}`;
}
