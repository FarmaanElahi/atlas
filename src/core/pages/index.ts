import { mount } from "svelte";
import type { Component } from "svelte";
import type { WidgetDefinition } from "@atlas/core/components/widget-bar/widgetbar";
import { applyTheme, ensureStyles } from "@atlas/core/components/ui/styles";
import Backup from "./backup/Backup.svelte";
import ChartInk from "./chartink/ChartInk.svelte";
import Earnings from "./earnings/Earnings.svelte";
import {
  BACKUP_ICON,
  EARNINGS_ICON,
  IPO_ICON,
  JOURNAL_ICON,
  MIGRATION_ICON,
  PINE_JS_ICON,
  SCANNER_ICON,
  WATCHLIST_ICON,
} from "./icons";
import Ipo from "./ipo/Ipo.svelte";
import Indicators from "./indicators/Indicators.svelte";
import Journal from "./journal/Journal.svelte";
import Migration from "./migration/Migration.svelte";
import Watchlist from "./watchlist/Watchlist.svelte";

function page(
  id: string,
  name: string,
  icon: string,
  component: Component<Record<string, never>>,
): WidgetDefinition {
  return {
    id,
    name,
    icon,
    mount(context) {
      ensureStyles(context.document);
      applyTheme(context.parent);
      mount(component, { target: context.parent });
    },
  };
}

export const pages: WidgetDefinition[] = [
  page("watchlist", "Watchlist", WATCHLIST_ICON, Watchlist),
  page("earnings", "Earnings", EARNINGS_ICON, Earnings),
  page("chartink", "ChartInk", SCANNER_ICON, ChartInk),
  page("ipo", "IPO", IPO_ICON, Ipo),
  page("journal", "Journal", JOURNAL_ICON, Journal),
  page("backup", "Backup", BACKUP_ICON, Backup),
  page("indicators", "Indicators", PINE_JS_ICON, Indicators),
  // Temporary: removed with the migration page once every device has moved.
  page("migration", "Migration", MIGRATION_ICON, Migration),
];
