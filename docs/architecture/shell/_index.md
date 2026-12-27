---
doc: shell/_index
description: Shell/build/auth/flags/design-system router
owns: []
related: []
last_verified: 2026-12-26
stub: false
---

# shell — app infrastructure & cross-cutting concerns

| Doc | One-liner | Owns |
|---|---|---|
| [build-config.md](build-config.md) | Root build/tooling + CI config | `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.mts`, `playwright.config.ts`, `playwright.fullstack.config.ts`, `.github/workflows/ci.yml` |
| [layout-and-design-system.md](layout-and-design-system.md) | Root layout, fonts, tokens, cascade layers, shared stylesheets, motion constants | `app/layout.tsx`, `app/globals.css`, `app/styles/{tokens,base,type,motion,shell}.css`, `lib/motion.ts` |
| [theme-and-motion.md](theme-and-motion.md) | Theme bootstrap, `useTheme`, `MotionRoot` | `components/shell/{ThemeScript,useTheme,MotionRoot}` |
| [app-chrome.md](app-chrome.md) | Top bar, class switcher, app menu, running head | `components/shell/{TopBar,ClassSwitcher,AppMenu,RunningHead}` |
| [auth-client.md](auth-client.md) | Supabase GoTrue REST client + localStorage session | `app/lib/auth.ts` |
| [session-refresh.md](session-refresh.md) | Invisible proactive-refresh driver | `components/SessionRefresher.tsx` |
| [feature-flags.md](feature-flags.md) | `APOLLO_ONLY` + the Apollo turn-streaming kill switch | `lib/flags.ts` |
| [sse-reader.md](sse-reader.md) | Shared SSE frame reader (Hoot Q&A + Apollo turn) | `lib/sse.ts` |

## Cross-cutting invariants
- `app/layout.tsx` is the single mount point for the fonts (Source Serif 4,
  Inter, JetBrains Mono), KaTeX CSS + `math.css`, the theme bootstrap, the owl
  filter and `<MotionRoot>`, and mounts `<SessionRefresher/>` **once**.
- `auth-client.md` is the **sole owner of the localStorage session shape**
  (`StoredSession`, key `hoot_auth_session_v1`); the proactive-refresh entry
  `ensureFreshStoredSession()` is driven by `session-refresh.md`.
- Env is per-Railway-service and per-deployment. Docs name env vars, never a
  Supabase project or flag value.
