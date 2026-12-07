---
doc: apollo/progress-page
description: Apollo progress route with mastery meters and recent attempts table
owns:
  - app/apollo/progress/page.tsx
  - app/apollo/progress/ProgressClient.tsx
  - app/styles/apollo-progress.css
related: [apollo/api-client, apollo/top-bar, apollo/progress-card, apollo/error-surface]
last_verified: 2026-12-06
stub: false
---

# Apollo progress page

The `/apollo/progress` route.

## Interface
- `app/apollo/progress/page.tsx` — `<Suspense>` wrapper whose fallback is a
  `.folio` `WaitLine` "Loading progress…", around `ProgressClient`.
- `app/apollo/progress/ProgressClient.tsx` (`"use client"`).

## Data flow
Reads `?class=` (Number). Without a `classId`: `ApolloTopBar` + a `.t-lead`
"Open your progress from the Apollo page so we know which course you're in."
With `classId`: `getStudentProgressDetailed(classId)` → `ApolloTopBar` (onBack →
`/apollo?class=`, `hideProgressLink`), `.t-display` "My progress",
`ApolloErrorSurface`, `ApolloProgressCard`, and two sections from
`data.detail`:
- **Concept mastery** — rows of `display_name` (`kind="authored"`), a labelled
  `ui/Meter` ("{name} mastery") and the `N%` as `aria-hidden` text (the meter
  already exposes it). This is the mastery estimate, NOT an attempt grade.
- **Recent attempts** — a real `<table>` (sr-only caption) inside a scrollable
  `.prose-table` region: concept (`kind="authored"`), difficulty (capitalised by
  CSS), the band as `.chip[data-grade={bandColorKey(band)}]` with
  `bandLabel(band)`, and the date via `Intl.DateTimeFormat` (day + short
  month). The band comes from `resolveBand(attempt)`; no band ⇒ `"?"`. Neither
  `letter` nor `score` is ever printed; `score` is read only by
  `resolveBand`.

Empty state (no mastery and no attempts): `Owl pose="sleep"` + "Nothing here
yet — teach Apollo your first problem and your progress will show up."
Styles: `apollo-progress.css`.

## Invariants & gotchas
- Types `StudentProgressDetailed`/`ProgressDetail`/`ConceptMastery`/
  `RecentAttempt` come from `apollo/api-client.md`.
- `key={a.attempt_id}` on attempt rows; duplicate ids from the mock backend
  log a React key warning (not a UI defect).

## Related
- [api-client.md](api-client.md), [top-bar.md](top-bar.md),
  [progress-card.md](progress-card.md), [error-surface.md](error-surface.md).
