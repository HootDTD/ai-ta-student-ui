---
doc: apollo/problem-panel
description: ApolloProblemPanel full-bleed problem band with optional two-line clamp
owns:
  - components/apollo/ApolloProblemPanel.tsx
related: [shared-ui/math-markdown, apollo/api-client]
last_verified: 2026-12-06
stub: false
---

# ApolloProblemPanel

The current problem as a full-bleed `.band` row at the top of the session.

## Interface
default `ApolloProblemPanel({problem: ApolloProblem|null, collapsed?})`.

## Data flow
Shows `problem.problem_text` **only**, rendered with
`<MathMarkdown kind="authored">` (plain text + the ASCII-math upgrader). Null ⇒
"No problem loaded yet." With `collapsed` the text folds to two lines: a clipped
`max-height` transition from its measured natural height (a ResizeObserver on
an inner wrapper sets `--problem-full` on `.apollo-problem__text`) down to
`2lh`. Not `-webkit-line-clamp` — that is not animatable and snapped. A
 `+` toggle (`aria-expanded`, `aria-controls`, `aria-label` "Show full
problem" / "Show less of the problem") expands it; `data-collapsed` /
`data-open` drive the styling. `ApolloPageClient` passes
`collapsed={!!report || chatHasTurns}`.

## Invariants & gotchas
- **HISTORY/INVARIANT (keep):** the former "Teach Apollo enough to solve for
  {target_unknown}" goal line was removed 2026-07-14 because it leaked the
  answer variable. `target_unknown` is still on the `ApolloProblem` type but is
  deliberately **not surfaced** here.
- Clamp with CSS only; never `.slice` problem text.

## Related
- `shared-ui/math-markdown`, [api-client.md](api-client.md).
