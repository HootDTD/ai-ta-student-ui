---
doc: shell/theme-and-motion
description: Theme bootstrap script, useTheme hook and the framer-motion config root
owns:
  - components/shell/ThemeScript.tsx
  - components/shell/useTheme.ts
  - components/shell/MotionRoot.tsx
related: [shell/layout-and-design-system, shell/app-chrome, shell/feature-flags]
last_verified: 2026-12-06
stub: false
---

# Theme & motion roots

## Interface
- **`ThemeScript()`** — no props. Renders `<script id="hoot-theme">` with a
  static inline bootstrap that toggles the `dark` class on `<html>` before first
  paint: `localStorage.theme === "dark"`, or no stored `"light"` and
  `prefers-color-scheme: dark`. Storage errors are swallowed. Mounted once in
  `<head>` by `app/layout.tsx`.
- **`useTheme()`** → `{ dark: boolean, toggle(): void }`. `dark` is read with
  `useSyncExternalStore` from a `MutationObserver` on `<html>`'s `class`
  (server snapshot `false`). `toggle()` adds `theme-transition`, flips `dark`,
  writes `localStorage.theme` (`"dark"`/`"light"`, errors ignored) and removes
  the transition class after 200 ms.
- **`MotionRoot({ children })`** — `framer-motion` `MotionConfig` with
  `reducedMotion="user"` and the default transition `DUR.swap` / `EASE.std`
  from `lib/motion.ts`.

- **Route/view entrance** — `DUR.view` (0.22s) / `--dur-view` (220ms) drive the one
  `view-in` keyframe (fade + 6px rise, `shell.css`) on everything under the top bar
  and the browse view swap; the top bar never animates, so the frame holds still
  across routes. No View Transitions (React 19.1 stable has no `<ViewTransition>`).

## Data flow
`ThemeScript` sets the initial class → every `useTheme()` consumer (only
`shell/AppMenu` today) observes it → `toggle()` writes class + storage.

## Invariants & gotchas
- The theme is initialized by `ThemeScript` on **every** route, including
  `APOLLO_ONLY` builds; `ApolloTopBar` no longer has its own initializer. Do
  not reintroduce per-page theme effects.
- Storage key is `theme`; dark mode is the `dark` class on `<html>` (Tailwind
  `dark` variant is class-based).
- The bootstrap is the only `dangerouslySetInnerHTML` in the app; its source is
  a constant with no request or user data. Keep it that way.
- `<html>` has `suppressHydrationWarning` because the script changes its class
  before hydration.

## Related
`shell/layout-and-design-system`, `shell/app-chrome`.
