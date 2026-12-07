---
doc: shell/build-config
description: package/next/tsconfig/eslint/postcss/ci.yml
owns:
  - package.json
  - next.config.ts
  - tsconfig.json
  - eslint.config.mjs
  - postcss.config.mjs
  - .github/workflows/ci.yml
related: [shell/layout-and-design-system, shell/feature-flags]
last_verified: 2026-12-07
stub: false
---

# Build & tooling config

## Interface
- **`package.json`** — name `ai-ta-ui` v0.1.0, private. Scripts: `dev` =
  `next dev --turbopack -p 3001` (student UI = **port 3001**), `build` =
  `next build`, `start` = `next start`, `lint` = bare `eslint`. Runtime deps:
  next ^15.5.9, react/react-dom 19.1.0, framer-motion, lucide-react,
  react-dropzone, and the math stack (react-markdown + remark-math +
  remark-gfm + rehype-katex + katex; `react-katex` was removed in the UI
  revamp, all math renders through `MathMarkdown`), and pdfjs-dist ^6 (the
  `/source` citation viewer; dynamically imported in the browser only, its
  worker emitted as a static asset via `new URL(…, import.meta.url)`). Dev deps: tailwindcss ^4 (via
  `@tailwindcss/postcss`), eslint ^9 + eslint-config-next 15.5.3, typescript ^5.
- **`tsconfig.json`** — `strict`, `moduleResolution: bundler`, path alias
  `@/*` → repo root (so `@/components`, `@/lib`; `app/lib/auth` is imported both
  as `@/app/lib/auth` and via relative paths).
- **`next.config.ts`** — empty config object (no rewrites, no image domains).
- **`eslint.config.mjs`** — flat config via `FlatCompat`, extends
  `next/core-web-vitals` + `next/typescript`.
- **`postcss.config.mjs`** — single `@tailwindcss/postcss` plugin (Tailwind v4;
  no `tailwind.config`).

## Data flow
`.github/workflows/ci.yml` runs `build` (npm ci → lint → build) aggregated into
the required **`ci-passed`** check. Triggers on push/PR to branches
`[main, staging, ApolloV3]`. A second **`docs`** job (Python 3.11 + PyYAML)
runs `scripts/docs/check_owns_coverage.py --check-size` and, on PRs whose base
is not `main`, the `--check-last-verified` gate. It is **required**:
`ci-passed` has `needs: [build, docs]` and asserts both succeeded. CI uses
Node 20.

## Invariants & gotchas
- **DRIFT:** the ci.yml header comment (lines 8-9) still calls
  `ApolloV3 = production line, staging = integration, main legacy`. This is
  **stale** — `main` is prod since 2026-07-12 and `ApolloV3` is retired. Document
  the real triggers; do not repeat the comment as truth.
- No UI test runner is wired and CI runs no tests; changed UI code must be
  called out as untested in PRs (log under `docs/_archive/runs/`). The only
  automated tests are the renderer's Node tests, run locally with
  `node --test scripts/dev/tests/` (not in CI, no package script).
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
