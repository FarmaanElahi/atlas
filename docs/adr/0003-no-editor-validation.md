# ADR 0003: Indicator scripts are not validated in the editor

- Status: Accepted
- Date: 2026-11-02

## Context

The Pine JS study contract is executed by the chart runtime. There is no validation API that can
decide whether a script is a valid study without compiling it in the chart. A separate checker would
duplicate the contract and still miss runtime behavior.

The scope of this change is authoring and injection: let the user write an indicator, save it, and
have the chart register it.

## Decision

The Indicators page does not validate scripts. It does not detect syntax errors, missing metainfo,
missing fields, duplicate study IDs, or chart-registration failures. Saving persists the source and
reloads the current tab. The chart-side injector compiles what it can, skips a study it cannot build,
and logs the failure to the console. The editor shows only its own save state.

## Consequences

- A broken script saves successfully and does not appear in the Indicators dialog. The user fixes
  the source and saves again.
- A duplicate or malformed study does not produce an editor error. The chart may omit it or show a
  failed study.
- There is no compile-result store, no per-script error badge, and no error toast.
- The editor stays a thin authoring surface; chart behavior remains the source of truth.
- If Atlas later adds validation, it must be built on the chart's actual compile path, not a parallel
  checker.
