---
doc: apollo/report-panel
description: ApolloReportPanel band-only scorecard dashboard with staged reveal
owns:
  - components/apollo/ApolloReportPanel.tsx
  - lib/apollo/reviewPointer.ts
  - app/styles/apollo-report.css
related: [apollo/api-client, apollo/session-page, shared-ui/math-markdown, shared-ui/ui-primitives, shared-ui/citation-chip, shared-ui/owl]
last_verified: 2026-12-24
stub: false
---

# ApolloReportPanel

Post-Done report: the per-topic feedback **scorecard** (ai-ta-backend PR #200
contract) as a full-width dashboard with a CSS-only staged reveal.

## Interface
default `ApolloReportPanel({report: DoneResponse, onRetry(), onEnd(), onNext(), busy?, label?})`.
`label` names the grade over the grade word, default "Teaching grade"; the Exam
view ([exam-view.md](exam-view.md)) passes "Exam grade".

## Layout
Root `section.apollo-report[data-grade={bandColorKey(band)}]`, a grid of four
areas. CSS (`apollo-report.css`) binds the key to a `--grade-*` family; no
band ⇒ no `data-grade` (neutral). The report page, the top bar and the
problem band widen from the folio to `--report-w` (1320px) while
`.apollo-report-view` is mounted.

- **Top strip** (`.apollo-report__top`, only when a band resolves): `Owl
  pose="stand" flight="report"`, then `.t-label` `label` over the
  band word from `resolveBand(rubric.overall)` / `bandLabel` as a `.t-figure`
  with a 2px family underline (never letter-substituted). Nothing else.
- **Actions** (`.apollo-report__actions`): `.btn` "Next problem", `.link--ui`
  "Try again from scratch" (fresh-slate attempt) and "End session"; the
  clicked one shows "Loading…" / "Restarting…" / "Ending…" with `aria-busy`
  while the parent's `busy` is set (local `pending`). Last in the DOM; at
  ≥1000px container width they sit at the top strip's right end.
- **Summary row** (`.apollo-report__summary`, only with a feedback block):
  `feedback.headline` (`kind="inline"`, `.t-lead`) with the `recap[]` lines
  under it, beside the boxed "Next step" (`next_step`, `kind="inline"`).
  Two columns at ≥1000px, stacked below.
- **Body** (`.apollo-report__body`): first, only when `number_note` is a
  non-empty string, `.apollo-report__number-note` (h2 "Your final number" over
  the backend's sentence as plain JSX text, never `MathMarkdown`: it quotes the
  student; no warning or grade colour); absent ⇒ no element. Then the topic
  cards across the full width.

Render ladder for the body, best-available first:
1. **Scorecard** (`report.topics` non-empty): `h2` "Topics" and an `ol` grid
   of cards (`li.apollo-report__card[data-status]`, by `weight` desc,
   auto-fill ≥340px columns). Each card: the `STATUS_LABEL` word
   (Covered/Partial/Missing, `n/a` as an `<abbr>` for unprobed) with an
   `aria-hidden` `.mark`, a decorative span-built bar (`aria-hidden`, no ARIA
   values), the topic name (`h3`, `kind="authored"`), then always-visible
   content: the matching `topic_feedback[].note` (`kind="inline"`), a quote
   (`resolveQuote`; `kind="plain"` in `<q>`), the (runtime-dead)
   misconception list printing "corrected"/"not corrected", "Where to
   review" (that topic's `review` pointers as a `.sources` row of boxed
   `CitationChip`s via the pure `reviewChipMeta` (`lib/apollo/reviewPointer.ts`; a web
   section's fields make its chip open the section view; no numerals), and "What full credit looks like" as a closed `ui/Disclosure` with `reference_text`
   (`kind="authored"`, so its ASCII math is typeset; a part repeated across
   the backend's " — " join is shown once),
   pinned to the card's foot. Unprobed cards are outlined, muted and say
   "Apollo never asked you about this one, so it isn't counted in your
   grade." With `feedback`, the flat `diagnostic_narrative` is suppressed.
2. No feedback block → no summary row; `diagnostic_narrative` in an open
   `Disclosure` (`kind="model"`) under the cards (or alone with no topics).

Quote source (`resolveQuote`): with a feedback block, ONLY its backend-gated
`quote`; without one, the topic's own `evidence_span`. Reveal: label fade, band
roll-in, underline draw, verdict, staggered cards, then next step and actions; each
is a `fill-mode: both` keyframe ending in the natural state (reduced-motion safe).

## Invariants & gotchas
- **Deploy-order safe:** `feedback`, `evidence_span`, `review`,
  `reference_text` are optional and `"unprobed"` is additive; an older backend
  gets the prior view.
- **Reveal policy:** `reference_text` is the ONLY model-answer surface; it is
  backend-gated (missed topics, post-grade) and collapsed by default. Never
  derive a fuller answer client-side or show it before the grade.
- **Band only — no numeric grade quantity** (user ruling 2026-08-23): no
  overall credit bar, no per-topic `NN%`, no `−N pts`, nothing numeric in
  `aria-*` or `title`. `score`/`credit`/`dock_points` stay on the wire; `score`
  is read only so `resolveBand` can derive a band from a pre-`band` payload.
  Putting a grade number back on screen is a regression. **Scope: UI-composed
  output only** — `headline`, notes and `diagnostic_narrative` are backend
  LLM prose rendered verbatim.
- The status word is each card's accessible carrier (mark and bar are
  `aria-hidden`). Don't drop it.
- Colour comes only from `bandColorKey`; the owl pose never encodes a grade.
- Not rendered: XP line / level-up banner.

## Related
- `shared-ui/math-markdown`, `shared-ui/ui-primitives` (`Disclosure`),
  `shared-ui/citation-chip`, [api-client.md](api-client.md),
  [session-page.md](session-page.md).
