---
doc: shell/app-chrome
description: Shared top bar, class switcher, app menu and running head
owns:
  - components/shell/TopBar.tsx
  - components/shell/ClassSwitcher.tsx
  - components/shell/AppMenu.tsx
  - components/shell/RunningHead.tsx
  - components/shell/SideNav.tsx
related: [shell/theme-and-motion, shell/layout-and-design-system, shared-ui/ui-primitives, shared-ui/wait-line, apollo/top-bar, hoot/chat-home-page, shell/feature-flags]
last_verified: 2026-12-06
stub: false
---

# App chrome (top bar family)

## Interface
- **`TopBar({ brand?, leading?, runningHead?, children })`** — `<header
  class="topbar">` with an inner `.folio`: `leading` slot, optional `.wordmark`
  (`"Hoot"` | `"Apollo"`), `runningHead` slot, then `.topbar__actions` holding
  `children` in caller order (class switcher, actions, menu). Server-safe (no
  hooks).
- **`ClassSwitcher({ classes, classId?, loading?, onSelect })`** — a `ui/Menu`
  whose trigger shows the current class name (or "Loading…" / "Select class")
  and a chevron; items mark `current`. Returns `null` when loaded with an empty
  list.
- **`AppMenu({ app, classId?, accountLabel?, hideProgressLink?, onSignOut,
  onGenerateReport?, onProgress?, onReturnToHoot?, mobileActions? })`** — a
  `ui/Menu` labelled "Menu" (text on desktop, `Ellipsis` icon <680px). Items in
  order: theme toggle (`useTheme`), Hoot → "Generate report", Apollo →
  "My progress" (only with a `classId`, not hidden, handler given), Apollo →
  "Return to Hoot" (**omitted when `APOLLO_ONLY`**), `mobileActions` (flagged
  `mobileOnly`), then "Sign out of {accountLabel}" as a new group.
- **`SideNav` kit** (`SideNav.tsx`; styles `.sidenav*` in `shell.css`) — the
  left navigation of Hoot (`HootHistoryRail`) and Apollo (`ApolloSidebar`),
  modelled on the Claude app sidebar. `SideNav({ label })` (`nav`),
  `SideNavGroup`, `SideNavRow({ icon?, current?, disabled?, onClick })` (one
  line: icon + truncating label; `aria-current` = ink on the page tone),
  `SideNavSection({ label, folded, onToggle })` (fold button + `inert` panel),
  `SideNavNote`, `SideNavMore`, and `useSideNavFolds(storageKey)` (folded
  section ids in `localStorage`, read after mount).
- **`RunningHead({ text })`** — `<div id="running-head" class="t-label">`
  wrapping `wait/RollingLine`, so text changes roll. Render once per top bar.

## Data flow
Pages (Hoot home, report viewer, `ApolloTopBar`) compose `TopBar` with these
pieces and pass their existing handlers. Coverage celebrations portal into
`#running-head`; the caller owns the queue and passes the current sentence.

## Invariants & gotchas
- `#running-head` is a portal target: keep exactly one per page.
- Return-to-Hoot visibility follows `APOLLO_ONLY` inside `AppMenu`; callers
  should not re-implement it.
- Mobile-only actions go through `mobileActions` so the desktop top bar keeps
  its own buttons.
- `.topbar__desktop` / `.topbar__mobile` (shell.css) use a tripled class
  selector so they outrank `.topbar button.t-nav`; otherwise a desktop-only
  `t-nav` button (Apollo "Start over") leaks into the <680px bar.

## Related
`shell/theme-and-motion`, `shared-ui/ui-primitives`, `apollo/top-bar`.
