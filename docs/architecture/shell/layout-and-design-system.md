---
doc: shell/layout-and-design-system
description: Root layout, fonts, tokens, cascade layers and the shared stylesheets
owns:
  - app/layout.tsx
  - app/globals.css
  - app/styles/tokens.css
  - app/styles/base.css
  - app/styles/type.css
  - app/styles/motion.css
  - app/styles/shell.css
  - lib/motion.ts
related: [shell/theme-and-motion, shell/app-chrome, shared-ui/ui-primitives, shared-ui/owl, shared-ui/wait-line, shared-ui/math-markdown, shell/session-refresh]
last_verified: 2026-12-28
stub: false
---

# Root layout & design system

## Interface
- **`app/layout.tsx`** — server `RootLayout`. Loads three variable Google fonts
  through `next/font/google`: **Source Serif 4** (`--face-serif`, opsz axis,
  italic), **Inter** (`--face-sans`, opsz, latin/latin-ext/greek, italic) and
  **JetBrains Mono** (`--face-mono`, latin/greek). Imports, in order,
  `./globals.css`, `katex/dist/katex.min.css`, then `./styles/math.css` (math
  overrides must come after KaTeX). `<html suppressHydrationWarning>` carries the
  three font variables; `<head>` holds `<ThemeScript/>`; `<body>` mounts
  `<SessionRefresher/>` **once**, `<OwlFilterDefs/>` once, and wraps children in
  `<MotionRoot>`. Metadata title `"Hoot - AI Teaching Assistant"`.
- **`app/globals.css`** — only a cascade index. Declares
  `@layer theme, base, components, utilities;`, imports Tailwind v4's
  `theme.css`/`preflight.css`/`utilities.css` into `theme`/`base`/`utilities`,
  then `styles/tokens.css` **unlayered**, `styles/base.css` into `base`, and every
  other `app/styles/*.css` into `components`. There is no `legacy` layer and no
  `tailwind.config` (v4, config in CSS).
- **`lib/motion.ts`** — JS twins of the CSS motion tokens: `DUR` (seconds:
  swap .16, fold .18, roll .28, page .36, fill .6), `EASE.std`
  `[.25,.1,.25,1]`, `EASE.out` `[.22,1,.36,1]`, `STAGGER = .04`,
  `CELEBRATION_MS = 3600` (running-head hold), `OWL_FRAME_MS = 220`.

## Stylesheets (`app/styles/`)
| File | Layer | Holds |
|---|---|---|
| `tokens.css` | none | palette (light `:root`, `html.dark`), grade + status families, fonts, spacing `--sp-1..11`, layout constants, z-index scale, Tailwind `@theme inline` bindings, class-based `dark` variant |
| `base.css` | base | box sizing, body type (17px/1.6 Inter on `--bg`), selection, `:focus-visible` outline (hidden on `[data-quiet-focus]`, set by `lib/focusHeading.ts`), scrollbars, `.theme-transition`, global reduced-motion rule, `.sr-only`, `button` cursor |
| `type.css` | components | `.t-display .t-figure .t-h2 .t-h3 .wordmark .fwn .t-lead(--ink) .t-body .t-ui .t-small .t-label .t-chrome .t-nav` |
| `motion.css` | components | `--dur-{swap,fold,roll,page,fill}`, `--ease`, `--ease-out`, `--linear`; `.roll`, `.fold`, keyframes `fadein`, `roll-in` |
| `shell.css` | components | page grid `.shell .main .scroller .folio .dock`, `.topbar*`, `.rail*`, `.sidenav*` (the `shell/SideNav` kit), `.row.turn` (positioned at all times: `popLayout` places the leaving wait line against it, and a transform would otherwise make it the container halfway), `#running-head`, and the single `.cite` / `.sources` / `.citation-chip*` rules (boxed source chips + hover card). Neighbouring numbers' hit areas overlap, so `.cite > button::before` keeps each number on top over its own glyph; `.cite .popover` has its own line height |

Surface/feature stylesheets are owned by their leaves: `primitives.css`
(shared-ui/ui-primitives), `owl.css` (shared-ui/owl), `waits.css`
(shared-ui/wait-line), `prose.css` + `math.css` (shared-ui/math-markdown),
`composer.css` (shared-ui/chat-kit), `whiteboard.css`
(inputs/whiteboard-chrome), `inputs.css` (hoot/work-turn), `voice.css`
(inputs/voice-ui), `live.css` (inputs/live), `auth.css` (shared-ui/entry-chrome),
`hoot.css` (hoot/chat-shell), `report-viewer.css` (hoot/report-viewer-page),
`source-viewer.css` (shared-ui/citation-chip),
`apollo-session.css` (apollo/chat-dock), `apollo-report.css`
(apollo/report-panel), `apollo-browse.css` (apollo/browse),
`apollo-progress.css` (apollo/progress-page), `apollo-levels.css`
(apollo/problem-levels), `apollo-tutor.css` and `apollo-recap.css` (apollo/tutor-chat),
`apollo-exam.css` (apollo/exam-view), and last `apollo-layout.css`
(apollo/session-layout), which re-sizes the Apollo session's shared roles.

## Visual language
- **Flat paper and ink.** Light page `--bg #ece3d2`, band `--bg-soft`, paper
  `--bg-panel`; ink `--text #1a1612`, `--muted`; `--accent` is the solid ink
  block (black in light, ivory in dark). `html.dark` swaps every value.
- **No shadows, no radius, no blur.** `@theme inline` sets `--radius-*`,
  `--shadow-*`, `--blur-*` to `initial`, so those Tailwind utilities emit
  nothing; controls use `border-radius: 0`. Depth comes from the band tint and
  1px rules: `--border` is decorative only, `--line-strong` is the control
  boundary (≥3:1 on all three surfaces).
- **Type.** Serif (Source Serif 4) for display, headings and the wordmark;
  Inter for body/UI; JetBrains Mono uppercase for labels, chrome and nav.
  `--serif/--sans/--mono` read Next's `--face-*` (separate names avoid a
  circular reference with Tailwind's `--font-*`).
- **Layout constants**: `--folio 760px`, `--gutter 24px`, `--measure 62ch`,
  `--label-col 112px` (hanging row label), `--rail 264px`, `--side 360px` (side rail),
  `--topbar-h` 56px (52px <680), `--hit 44px`. Mobile <680px, margin owl at a
  page container width of 940px, in-layout rails/side panel at ≥1200px.
- **Grade families** `--grade-{a,b,c,d,f}-{ink,solid,bg,border}`; status tokens
  (`--success-*` = a, `--warning-*` = c, `--danger-*` = f) are aliases. All five
  families stay defined; `bandColorKey` (`lib/apollo/bands.ts`) is the only
  band → key map and CSS maps key → family via `data-grade`.
- **Owl sprites** are `public/owl/*.png` (described, not code-owned), drawn by
  `components/owl/Owl.tsx`; in dark theme the `#owl-ink-dark` SVG filter from
  `OwlFilterDefs` inverts ink to ivory (see shared-ui/owl).

## Invariants & gotchas
- Tokens must stay **unlayered** so they beat every layer; never add
  `!important` to layered rules (it reverses layer priority). The only
  `!important` are the reduced-motion block in `base.css` and math.css's
  `.katex-error`.
- Reduced motion: CSS animation is neutralized globally by `base.css`;
  framer-motion is covered by `MotionRoot` (`reducedMotion="user"`). Reveals use
  keyframes whose end state is the natural one, so nothing is hidden.
- Keep the CSS durations and `lib/motion.ts` in sync by hand.
- Text is never dimmed with opacity to show state; use `--muted`. State tint
  goes on fills and rules, not labels.
- KaTeX CSS import + `math.css` after it are load-bearing for all math.
- `next/font/google` fetches at build time; an offline `next build` fails on
  font download.

## Related
`shell/theme-and-motion` (theme bootstrap, MotionRoot), `shell/app-chrome`,
`shared-ui/ui-primitives`, `shared-ui/math-markdown`, `shell/session-refresh`.
