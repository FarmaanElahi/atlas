# Glossary

## Pine JS

The way Atlas indicators are authored: Pine-style indicator logic written as JavaScript. A Pine JS
indicator defines a study with metainfo, a constructor, and a per-bar function. It is not Pine Script
and not a general-purpose JavaScript module.

## Indicator

A user-authored Pine JS study that Atlas registers with the chart. An indicator is stored as an
indicator script and becomes a study when the chart loads. It appears in the host Indicators dialog;
saving it does not add it to a chart.

## Indicator script

The stored, editable form of one indicator: its source and settings. A script is what the user
creates, saves, enables, disables, and deletes in the Indicators page. The chart never sees a script;
it sees the study the script produces.

## Script name

The display name of an indicator script in the Indicators page. It is chosen when the script is first
saved and cannot be changed afterwards; a different name requires a new script. It is unique among
scripts. It is not the study's name in the Indicators dialog; that name comes from the Pine JS
source.

## Study

The runtime object a chart receives from an indicator script's `createStudy` function. The chart owns
the study's lifecycle: it draws its plots, stores it in a saved layout, and restores it on load. A
study is not a script.

## Study name

The name and description a study declares in its metainfo. They label the study in the Indicators
dialog and the chart legend. Along with the study ID, they are part of the identity the chart uses
to restore the study from a saved layout.

## Study ID

The identifier a study declares in its metainfo. It is user-authored and must be unique among the
studies Atlas registers; Atlas does not generate or rewrite it. The chart uses the study ID, together
with the study name and description, to identify the study in a saved layout.

## Indicators page

The Atlas widget-bar page named "Indicators". It is where indicator scripts are created, edited,
enabled, disabled, and deleted.

## Indicators dialog

The host chart's own dialog for adding indicators to a chart. Atlas does not own or replace it.
Registering an indicator script makes its indicator available there; it does not add the indicator to
the chart.

## Injection

Making Atlas indicators available to a chart by returning their studies from the widget's
custom-indicators getter before the chart is constructed. Injection is what lets a chart restore an
indicator that is already in its saved layout.

## Registration

The chart-side step that compiles an enabled indicator script and returns its study from the
custom-indicators getter. A registered indicator appears in the Indicators dialog.

## Failed study

A study in a chart's saved layout that no enabled indicator script provides, usually because the
script was deleted or disabled. Atlas does not remove it; the chart shows it as a failed study.

## Host indicator

An indicator provided by the broker or the charting library. Atlas does not own host indicators; it
lists its indicators alongside them in the Indicators dialog and never replaces the host's
custom-indicators getter.
