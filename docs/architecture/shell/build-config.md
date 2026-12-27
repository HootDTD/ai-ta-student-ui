---
doc: shell/build-config
description: package/next/tsconfig/eslint/postcss/vitest/playwright/ci.yml
owns:
  - package.json
  - next.config.ts
  - tsconfig.json
  - eslint.config.mjs
  - postcss.config.mjs
  - vitest.config.mts
  - playwright.config.ts
  - playwright.fullstack.config.ts
  - .github/workflows/ci.yml
related: [shell/layout-and-design-system, shell/feature-flags]
last_verified: 2026-12-27
stub: false
---

# Build & tooling config

## Interface
- **`package.json`** — name `ai-ta-ui` v0.1.0, private. Scripts: `dev` =
  `next dev --turbopack -p 3001` (student UI = **port 3001**), `build` =
  `next build`, `start` = `next start`, `lint` = bare `eslint`, `typecheck` =
  `tsc --noEmit`, `test` = `vitest run`, `e2e` and `review` = `playwright test` with that project. Runtime deps:
  next ^15.5.9, react/react-dom 19.1.0, framer-motion, lucide-react,
  react-dropzone, and the math stack (react-markdown + remark-math +
  remark-gfm + rehype-katex + katex; `react-katex` was removed in the UI
  revamp, all math renders through `MathMarkdown`), and pdfjs-dist ^6 (the
  `/source` citation viewer; dynamically imported in the browser only, its
  worker emitted as a static asset via `new URL(…, import.meta.url)`), zod
  (`inputs/contract.md`) and perfect-freehand (whiteboard strokes). Dev deps: tailwindcss ^4 (via
  `@tailwindcss/postcss`), eslint ^9 + eslint-config-next 15.5.3, typescript ^5, vitest,
  @playwright/test (exact version: it fixes the browser build), @axe-core/playwright.
  `overrides` holds `playwright-core` to the same version, or axe brings a second one.
- **`tsconfig.json`** — `strict`, `moduleResolution: bundler`, path alias
  `@/*` → repo root (so `@/components`, `@/lib`; `app/lib/auth` is imported both
  as `@/app/lib/auth` and via relative paths).
- **`next.config.ts`** — one response header on every path, `Permissions-Policy: microphone=(self)`:
  Talk may ask for the microphone, an embedded page may not. Only Chromium enforces it. No rewrites.
- **`eslint.config.mjs`** — flat config via `FlatCompat`, extends
  `next/core-web-vitals` + `next/typescript`.
- **`postcss.config.mjs`** — single `@tailwindcss/postcss` plugin (Tailwind v4;
  no `tailwind.config`).
- **`vitest.config.mts`** — unit tests: `lib/**/*.test.ts` beside the code, Node
  environment. `.mts` because the package is not `type: module`.
- **`playwright.config.ts`** — browser tests in `tests/e2e/`, Chromium only.
  `npm run e2e` starts the mock backend (8787, no artificial delay), builds the app
  against it and serves it on 3001; stop a dev server first. The `review` project (not in CI) writes
  screenshots of the input surfaces to `test-results/review/` and asserts nothing about looks. Those
  surfaces are listed once, in `tests/e2e/surfaces/`; `a11y.spec.ts` runs axe on the same list, in the light theme
  at 1440 px and the dark theme on a phone. `tests/e2e/journeys/` takes whole turns on six screens.
- **`playwright.fullstack.config.ts`** — `npm run e2e:fullstack` runs `tests/e2e/fullstack/` against the real backend
  with scripted models, from `../ai-ta-backend` and its `.venv`. Not in CI: it needs that checkout and its local
  database, started as `docs/architecture/inputs/_index.md` there says.

## Data flow
`.github/workflows/ci.yml` runs `build` (npm ci → lint → build, which type-checks
tests too), `unit` (vitest) and `e2e` (Playwright; uploads `test-results/` on
failure; three shards, one check), aggregated into the required **`ci-passed`** check. Triggers on push/PR to
branches `[main, staging, ApolloV3]`. The **`docs`** job (Python 3.11 + PyYAML)
runs `scripts/docs/check_owns_coverage.py --check-size` and, on PRs whose base
is not `main`, the `--check-last-verified` gate. `ci-passed` has
`needs: [build, unit, e2e, docs]` and asserts all four succeeded. CI uses
Node 22 (vitest needs 22.12 or newer).

## Invariants & gotchas
- **DRIFT:** the ci.yml header comment (lines 8-9) still calls
  `ApolloV3 = production line, staging = integration, main legacy`. This is
  **stale** — `main` is prod since 2026-07-12 and `ApolloV3` is retired. Document
  the real triggers; do not repeat the comment as truth.
- Most existing UI has no browser test; changed UI code without one must be called
  out as untested in PRs (log under `docs/_archive/runs/`).
- The Node tests in `scripts/dev/tests/` (renderer, Apollo helpers) are not in CI:
  `node --test scripts/dev/tests/*.test.mjs`. Node 22 rejects the bare directory form.
- Browser tests run one at a time: they share one mock backend, whose switches and
  reset are global.
- Local preview without the real backend: the mock stack in
  `scripts/dev/mock/` (see its `README.md`); dev-only, not imported by the app.
- `next/font/google` downloads fonts at build time; `next build` needs network.

## Env flags
`NEXT_PUBLIC_*` values are inlined at **build time**, so any client flag is fixed
per built image / per Railway service, not per user (see `feature-flags.md`).

## Related
- [layout-and-design-system.md](layout-and-design-system.md) — Tailwind v4 +
  globals consumed via this PostCSS/tsconfig setup.
- [feature-flags.md](feature-flags.md) — build-time `NEXT_PUBLIC_*` inlining.
