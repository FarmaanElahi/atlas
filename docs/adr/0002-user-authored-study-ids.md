# ADR 0002: Study IDs are user-authored

- Status: Accepted
- Date: 2026-11-02

## Context

Every study declares an identifier in its metainfo. The chart uses that identifier to restore the
study from a saved layout. The previous implementation required a specific `@tv-basicstudies-1`
suffix because its label renderer discovered Atlas studies by ID. Custom label rendering is out of
scope for this change, so that constraint no longer applies.

Atlas could assign IDs from stored script IDs, which would make duplicates impossible. It would also
take control of a value the user can see and change in the source.

## Decision

The user writes the study ID in the Pine JS source. Atlas does not generate, rewrite, validate, or
enforce a format for it. It registers the enabled scripts it can compile and skips a study whose ID
is already registered in the same pass, logging the failure to the console. The editor shows no
validation result.

## Consequences

- Copying a script without changing its ID produces a duplicate; the chart or the injector rejects
  the second study, and the user can edit or delete it.
- Changing a study ID, name, or description in the source can make the chart drop the study from its
  saved layout. The user is responsible for the change.
- Atlas carries no ID migration logic and no ID validation UI.
- If a future feature needs to find Atlas studies by ID, for example label rendering, it must not
  assume an Atlas-owned ID format. It must use another explicit registry or the set of studies
  returned by the current getter.
