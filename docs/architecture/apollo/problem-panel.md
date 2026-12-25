---
doc: apollo/problem-panel
description: ApolloProblemPanel, the problem pane beside the conversation and the narrow-screen problem bar
owns:
  - components/apollo/ApolloProblemPanel.tsx
  - lib/apollo/problemBlocks.ts
related: [shared-ui/math-markdown, apollo/api-client, apollo/session-layout, apollo/session-page, apollo/tutor-chat]
last_verified: 2026-12-24
stub: false
---

# ApolloProblemPanel

The current problem, whole. It never folds or clamps. CSS
([session-layout.md](session-layout.md)) makes it a pane left of the
conversation on a wide screen and a 44px bar under the top bar on a narrow one.

## Interface
default `ApolloProblemPanel({problem: ApolloProblem|null, ref?: Ref<ProblemPanelHandle>})`;
the handle's one method, `close()`, shuts the narrow-screen problem. Plus `PROBLEM_ASIDE_ID`, an empty slot under the statement that a stage view may
portal into (the tutor's step list on wide). The slot is hidden while empty.

`hasMarkdown(text)` says whether a text block holds a list, heading, quote,
fence, table dash row, bold or inline code (maths is ignored).

`problemBlocks(text)` splits a statement into `text` and `table` blocks (a row
starting with `|` followed by a dash row). A pipe that is escaped or inside
`$...$` is not a cell boundary.

## Data flow
Shows `problem.problem_text` **only**: a text block through
`<MathMarkdown kind="authored">`, or, when `hasMarkdown`, through the reply
renderer (`kind="model"`, citations off, after `upgradeAuthored`), so a plain
statement keeps its line breaks; table blocks as a real table with each cell
through `authored`. A wide table scrolls inside itself. Null gives "No problem
loaded yet." The bar's one line and the picker's rows stay `authored`.

On a narrow screen the bar (first line of the statement, `aria-expanded`,
labels "Show full problem" / "Hide problem") opens the whole problem in the
transcript's place. It closes on a second tap, on Escape with focus inside, and
on `close()`. On a coarse pointer a tap first blurs the textarea, so
the keyboard closes.

## Invariants & gotchas
- **HISTORY/INVARIANT (keep):** the former "Teach Apollo enough to solve for
  {target_unknown}" goal line was removed 2026-07-14 because it leaked the
  answer variable. `target_unknown` is still on the `ApolloProblem` type but is
  deliberately **not surfaced** here.
- Never `.slice` the statement shown in the body; the bar's one line is an
  ellipsis in CSS.
- `close()` commits with `flushSync`, so callers run it **before** updating the
  conversation: transcript rows that re-render while the transcript is collapsed
  are measured there by framer-motion and slide up from the bottom. From an
  effect, call it in a microtask (React cannot flush during a render or commit).
- The wide pane has no state and no control: it is identical from the first step
  to the report.

## Related
- `shared-ui/math-markdown`, [api-client.md](api-client.md).
