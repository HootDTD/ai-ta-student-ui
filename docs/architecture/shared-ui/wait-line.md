---
doc: shared-ui/wait-line
description: Shared wait row (rolling sentence, stage trail, flying owl) and waits.css
owns:
  - components/wait/WaitLine.tsx
  - components/wait/RollingLine.tsx
  - components/wait/StageTrail.tsx
  - app/styles/waits.css
related: [shared-ui/owl, apollo/grading-progress, apollo/chat-dock, hoot/chat-shell, shell/app-chrome]
last_verified: 2026-12-06
stub: false
---

# Wait line

Every loading or in-flight state (boot excepted) is one of these rows.

## Interface
- **`RollingLine({ text })`** — `span.roll` with an `AnimatePresence
  mode="popLayout"`; each new `text` rolls up in (`DUR.roll`, `EASE.out`), the
  old one rolls out and is `aria-hidden` while exiting.
- **`StageTrail({ stages })`** — `ol.wait__trail` (`aria-hidden`) of reached
  stage words in arrival order; the last has `aria-current="step"`. An empty
  array still reserves the line height.
- **`WaitLine({ text, label?, stages?, note?, stage?, className?,
  externalStatus? })`** — `div.row.wait` with a label cell holding a
  `flying` `Owl flight="turn"` and a body: the `aria-hidden` rolling sentence
  (`...` → `…`), an `sr-only` `role="status"` copy of it unless
  `externalStatus`, optional trail and `.wait__note`. `data-stage={stage}`;
  `data-simple` when there is neither label nor stages (compact loader); a
  simple loader fades in after a 200 ms grace (`waits.css`) so a fast load
  hands straight to its content without the line blinking.

## Invariants & gotchas
- Visuals are `aria-hidden`; the announcement is the status text. Grading and
  transcripts pass `externalStatus` and own their own initially-empty live
  region, so there is never a second live region.
- Stages are words for steps already reached; nothing claims completion, no
  checkmarks, no percentages.
- The wait owl uses `flight="turn"`, so it flies to the reply row's perch when
  the reply replaces the wait.

## Related
`apollo/grading-progress`, `apollo/chat-dock` (`ApolloTurnWait`),
`hoot/chat-shell` (`HootThinking`).
