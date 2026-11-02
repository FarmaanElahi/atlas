# ADR 0001: Register indicators through the chart's custom-indicators getter

- Status: Accepted
- Date: 2026-11-02

## Context

The chart restores studies from a saved layout when it constructs. A user indicator that is already
on a chart can only be restored if the chart can resolve its study while it is starting. The
charting library exposes a widget option that returns custom studies; the previous Atlas
implementation chained that option before construction.

Adding a study to a live chart after startup is not part of the supported widget API. It would also
not cover the restore path on the next load.

## Decision

Atlas chains the widget's custom-indicators getter (`custom_indicators_getter` /
`getCustomIndicators`) through `onBeforeWidgetConstruct`, preserving the host's own getter. The
getter compiles every enabled indicator script and returns the resulting studies alongside the
host's. Atlas does not patch the chart after startup.

Saving an indicator is the registration boundary: the editor persists the script and reloads the
current broker tab. The reload re-runs the getter, so the indicator appears in the Indicators dialog
and any study already in the saved layout is restored. Saving does not add the study to the chart.

The store is asynchronous, so the getter awaits it. The getter is installed before construction; it
does not poll and it does not use a timer.

## Consequences

- A saved indicator is available in the host Indicators dialog after the reload; the user still
  chooses whether to add it.
- An indicator already on the chart restores automatically on every load while its script is
  enabled.
- New indicators cannot appear in an already-open chart without a reload. That is the accepted cost
  of using the supported restore path.
- Only the tab where Save was clicked is reloaded. Other broker tabs pick up the change when they
  next load.
- The host's own custom indicators keep working because the getter is chained, never replaced.
- A deleted or disabled script leaves its study in the chart's saved layout. Atlas does not clean it
  up; the chart shows a failed study.
- The store is asynchronous and the getter awaits it. If the store cannot be read, the chart still
  starts with the host's indicators.
