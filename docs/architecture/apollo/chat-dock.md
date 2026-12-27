---
doc: apollo/chat-dock
description: Apollo dock pieces (turn wait body, coverage tally, finish line) and apollo-session.css
owns:
  - components/apollo/ApolloTurnWait.tsx
  - components/apollo/ApolloCoverageMeter.tsx
  - components/apollo/ApolloFinishLine.tsx
  - app/styles/apollo-session.css
related: [apollo/chat, apollo/coverage-celebrations, apollo/grading-progress, apollo/session-page, shared-ui/wait-line, shared-ui/ui-primitives]
last_verified: 2026-12-27
stub: false
---

# Apollo chat dock pieces

Presentational parts split out of `ApolloChat`; state stays in the chat.

## Interface
- **`ApolloTurnWait({ sentence, stages })`** (default) — body of the in-flight
  Apollo (or ask-mode Hoot) row: rolling sentence (`...` → `…`, `aria-hidden`)
  and `StageTrail`. Named exports: `APOLLO_STAGE_WORDS` (SSE `working` stage →
  trail word: accepted → Listening, reading → Reading, thinking → Thinking;
  `grading` deliberately absent) and `nextTrail(trail, stage)` (appends a new
  mapped word once; unknown stages add nothing).
- **`ApolloCoverageMeter({ coverage, listOpen, onToggleList, listId })`**
  (default) — `ui/Tally` of addressed-of-total topics (`role="progressbar"`,
  "Topics addressed") plus the `coverageMeterLabel` text as a disclosure button
  (`aria-expanded`, `aria-controls={listId}`) for the checklist;
  `data-open` when topics remain open.
- **`ApolloFinishLine({ coverage, doneDisabled, grading, onDone })`**
  (default) — `.apollo-finish`: the checklist panel (`.apollo-checklist`,
  `inert` while closed; always open when there is no coverage) wrapping the
  empty `#coverage-list` portal target (`COVERAGE_LIST_ID`), then one 44px
  row: the note "Apollo will try to solve the problem using only what you
  taught it." on the left (replaced by the meter once there is coverage; the
  note then stays as an `sr-only` paragraph), and the Done `.link--chrome`
  button on the right: "I'm done teaching →", or "Grading your teaching…"
  while `grading`; `aria-describedby` the note in both states.

## apollo-session.css
The speech-bubble transcript and welcome (`--av` owl column, see
[chat.md](chat.md)), stage/scroller/dock, the floating error line (`.apollo-error-slot`,
`.apollo-error-line`, `.apollo-stage-error`), wait row, finish line,
checklist, tally/meter, coverage pop and list items, and ask-mode status.
Components layer.

The conversation's type is set by two variables on `.apollo-session
.apollo-chat`: `--chat-font` (14px) and `--chat-lh` (1.5). The bubble padding
(`--bubble-pad`), the row padding (`--turn-pad`), the owl's position and the
bubble's tail are all computed from them through `--first-line` (the centre of
a bubble's first line from the top of its row), so changing the size is a
change to those two numbers only. `apollo-layout.css` applies the same
variables to the `.prose` / `.plain` text inside a bubble
([session-layout.md](session-layout.md)).

## Invariants & gotchas
- The Done label keys on `grading` (= `showGradingPanel`), never `busy`.
- `#coverage-list` must exist exactly once; `ApolloCoverageCelebrations`
  portals the "Topics covered" list into it.
- Coverage counts are allowed (not a grade); no grade number
  appears here.
- Wait visuals are `aria-hidden`; the transcript status announces.

## Motion notes
- The compose block unmounts while the grading row is visible. `ApolloChat` keeps the draft in a `draftStore` ref
  (cleared on send) so a failed grade returns it, parks focus on the dock (`tabIndex=-1`) when the block leaves, and
  refocuses the composer when it returns.
- The dock is `motion.div layout="position"`: height changes slide its top edge; a full `layout` scaled and stretched the composer/grading row.
- The Ask Hoot status line is an always-mounted `.apollo-ask-fold` (grid-rows fold, inert when closed) with a separate sr-only live span.
