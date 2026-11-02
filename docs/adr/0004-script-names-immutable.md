# ADR 0004: Script names are immutable in v1

- Status: Accepted
- Date: 2026-11-02

## Context

An indicator script has a display name in the Indicators page and a study name and description in
its Pine JS source. The chart's saved layout stores the study by the identity declared in its
metainfo: its ID, name, and description. The Atlas display name is not the chart's key; it is the
user's handle for the stored script.

The user asked that scripts not be renameable in v1. The chart-side identity already lives in the
source, and renaming the Atlas label would create a second name for an indicator that may already be
on a chart. There is no migration path for existing layouts.

## Decision

A script's display name is chosen on first save and cannot be changed afterwards. A user who wants a
different name creates a new script. The source stays fully editable, including the study name and
study ID.

## Consequences

- The script list stays stable, and the name is a reliable handle for support and screenshots.
- Fixing a typo in the display name requires creating a new script. That is the accepted cost.
- The no-rename rule does not protect the chart layout by itself: the user can still change the study
  ID, name, or description in the source, and the chart may drop the study. ADR 0002 makes that the
  user's responsibility.
- Revisit rename only after verifying the chart's layout key on a live chart and providing a
  migration story.
