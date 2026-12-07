---
doc: apollo/top-bar
description: ApolloTopBar composing the shared top bar, class switcher and app menu
owns:
  - components/apollo/ApolloTopBar.tsx
related: [apollo/api-client, hoot/qa-proxies, shell/feature-flags, shell/app-chrome, shell/auth-client]
last_verified: 2026-12-06
stub: false
---

# ApolloTopBar

Top bar for every Apollo page, composed from the shared `shell/app-chrome`
pieces.

## Interface
default `ApolloTopBar({classId?, onBack?, backLabel?, onToggleSidebar?,
sidebarOpen?, hideClassSwitcher?, hideProgressLink?, actions?, maxWidthClassName?, runningHead?,
mobileActions?})`. `maxWidthClassName` is accepted but ignored (one `.folio`).

## Data flow
- `leading`: an optional sidebar toggle (browse; always shown, labelled
  "Open/Close sidebar" from `sidebarOpen`) or a back button ("Problems" text
  on desktop).
- Without `runningHead`: the "Apollo" wordmark plus, unless
  `hideClassSwitcher` (browse: courses live in the sidebar), a `ClassSwitcher`
  fed by `listMyClasses()` on mount; selecting another class does
  `router.push('/apollo?class={id}')`. With `runningHead` (the session page):
  `<RunningHead text>` replaces the wordmark and switcher.
- `actions` render as given (the session passes "Start over"), then `AppMenu app="Apollo"`: theme toggle, "My progress"
  (`/apollo/progress?class=`) unless `hideProgressLink`, "Return to Hoot"
  (`/`; hidden by `AppMenu` under `APOLLO_ONLY`), `mobileActions`, and
  "Sign out of {email}" → `clearStoredSession()` then `router.push('/')`.

## Invariants & gotchas
- The class list is fetched **independently of `classId`**, so the switcher
  still renders on the "no class in URL" screens and lets the student fix it.
- The theme is no longer initialized here: `ThemeScript` in `app/layout.tsx`
  runs on every route, including `APOLLO_ONLY` builds.
- Consumed by `ApolloBrowse`, `ApolloPageClient`, `ProgressClient`.

## Env flags
`NEXT_PUBLIC_APOLLO_ONLY` (via `AppMenu`).

## Related
- `shell/app-chrome`, [api-client.md](api-client.md) (`listMyClasses`),
  [qa-proxies.md](../hoot/qa-proxies.md) (`/api/my-classes`).
