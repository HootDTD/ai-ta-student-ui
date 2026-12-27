---
doc: apollo/chat
description: ApolloChat teaching conversation, turn transport seam, Ask Hoot asides and the Done guard
owns:
  - components/apollo/ApolloChat.tsx
related: [apollo/composer-inputs, apollo/chat-dock, apollo/api-client, apollo/echo-guard, apollo/error-surface, apollo/grading-progress, apollo/session-page, shell/feature-flags, shell/sse-reader, shared-ui/chat-kit, shared-ui/math-markdown, shared-ui/owl]
last_verified: 2026-12-28
stub: false
---

# ApolloChat

Apollo teaching conversation. Renders with the shared chat kit
(`Transcript`/`Turn`, see `shared-ui/chat-kit`, and `ApolloComposer`, the shared
`Composer` plus Sketch and Talk, see [composer-inputs.md](composer-inputs.md));
`courseId` (the session's `search_space_id`) is passed on to it. The dock parts
(turn wait, coverage meter, finish line) are in [chat-dock.md](chat-dock.md).

## Interface
default `ApolloChat({sessionId, initialMessages,
onCoverageSnapshot(topics), onDoneClicked(), onDoneFromChat?(result),
initialCoverage?, askHootAvailable?, disabled?, grading?,
onConversationAction?(), pageError?, onDismissPageError?()})`. `ChatMessage = {id?, role, content, intent?,
aside?}` (exported; `id` is a client-only stable key). Also exports
`GradedCoverage` and the pure helpers `readGradedCoverage(resp)`,
`coverageMeterLabel(coverage)`, `doneWarningText(open)`,
`apolloTurnMessages(resp, wasAskMode)`.

**Turn transport (one seam).** `handleSend` reads
`apolloTurnStreamingEnabled()` per send and awaits `sendChatStreamed` (SSE,
default) or `sendChat` (blocking). Both resolve to the same `ChatResponse`;
everything after the await (messages, coverage reconcile, aside count,
`onDoneFromChat`, error surface, rollback) is shared.

While streaming, local `turn: {id, note, replied, grading, stages} | null`
carries progress: `working` frames set `note` (the wait sentence) and feed
`stages` through `nextTrail`; `working(grading)` latches `turn.grading`.
`reply` appends Apollo's text at once and hides the wait; a later `working`
brings it back. The in-flight row id is reused by the provisional reply and
the settled turn, so the row is never remounted. The settled payload
replaces the provisional bubble (a reference-aside turn settles as two).

**Rows.** Student → `Turn speaker="student"` with `kind="plain"`. Apollo →
`Turn speaker="apollo"`, `kind="model"`; only the latest Apollo turn carries
the owl (`Owl flight="turn"`). Hoot asides (`intent` `reference_aside` or
the live-only `hoot_answer`) → `Turn speaker="hoot-aside"`, sublabel "from the
course materials" when in scope, `inScope={false}` otherwise, body
`kind="model"` with `notes={false}` plus `SourceNotes linkable` (chips open the
`/source` viewer; aside citations carry `teacher_upload_id` and `excerpts`).
The wait row is `Turn` with a flying owl and `ApolloTurnWait`; the
`Transcript` status gets the wait sentence while `sending`. Before the first
turn: `.apollo-chat__welcome` — a `stand` owl (`flight="turn"`) beside
"I'm listening — walk me through your thinking." as its speech bubble
(`.apollo-bubble`); no owl in the dock. `onConversationAction` fires on a send, Ask Hoot, Done and "Grade anyway",
before the handler's own state updates, so the narrow-screen problem has closed
when the transcript re-renders ([problem-panel.md](problem-panel.md)).

**Bubbles (CSS only, `apollo-session.css`, scoped to `.apollo-chat`).** The
transcript is speech bubbles, in the same style as the opening line: Apollo's
`.row__body` is a soft filled bubble on the left beside an owl column (the
row with the owl carries the tail); the student's is right-aligned in the
band colour; a Hoot aside is an outlined bubble (dashed when out of scope)
under its visible label. "You"/"Apollo" names are visually hidden, not removed.

The composer passes `enterSends`: Enter sends, Shift+Enter is a new line
([chat-kit](../shared-ui/chat-kit.md)).

**Ask Hoot** (button-gated aside lane): visible only when `askHootAvailable`
(server mirror of the backend aside gate). "Unsure? Ask Hoot!" is an
`extraActions` link in the Composer; ask mode sets the placeholder "Ask a
question about the course material…", Composer `mode="ask"` (dashed frame),
and a `header` status line with Cancel (`aria-live`). The submit snapshots
`askMode` and adds `ask_hoot: true` for that send only; ask mode always exits
when the response resolves. A non-aside answer in ask mode is tagged
`hoot_answer` (client-only). `asideCount` seeds from reloaded history and is
overwritten by `resp.intent_executed.aside_count`; at 3 the button disables
with matching `title` and `aria-label`.

**Done guard.** `doneGuardOpen = confirmingDone && coverage.open > 0`
(derived). Done with open topics shows a warning `Notice` (`role="alert"`,
`doneWarningText`) in the dock with "Keep teaching" (focused) and "Grade
anyway" (calls `onDoneClicked`); Done is disabled while it is up. Sending a
turn clears it. Chat-affirmed done (`intent_executed`) is unguarded.

**Echo guard.** `isEchoOfApolloTurn(draft, lastApolloMessage)` confirm-gates a
hit (`window.confirm`); see [echo-guard.md](echo-guard.md).

## Data flow
`handleSend` → optimistic student turn → transport → settle:
`apolloTurnMessages`, `onKgUpdate`, `onCoverageSnapshot`, `readGradedCoverage`
(seeded from `initialCoverage`), and on `intent_executed.intent === 'done'`
`onDoneFromChat`. An error before `reply` landed pops the optimistic student
turn and puts the draft back in the box (`Composer.restore`, with `unsent` on
the error line); after `reply` the turn stays. Errors show as one compact `ApolloErrorSurface` line in
`.apollo-error-slot`: absolutely positioned just above the dock's content, so
the composer and transcript never move. The same line shows the page's
`pageError` (e.g. Done with nothing taught); a send or Dismiss clears both.

Layout: `section.apollo-stage.apollo-chat` = a `.scroller > .folio` with the
transcript (always re-pinned to the bottom; no Jump link) over a layout-
animated `.dock.apollo-dock` (always pinned to the bottom of the window):
guard notice, the floating error slot, `ApolloGradingProgress` (when grading), then — until the 600 ms grace has
elapsed — the Composer and `ApolloFinishLine` (cross-faded out).

## Invariants & gotchas
- **One seam, not two paths**: the streaming flag only chooses the awaited
  call; never duplicate settle/error logic.
- The post-`reply` rollback exception is deliberate: a reply the student read
  is never torn off the screen. Pre-`reply` failures roll back.
- **`showGradingPanel = grading || turn.grading` is the single "a grade is
  running" signal** (grading wait mount, Done label, dock swap via
  `useGraceElapsed`, which mirrors `GRADING_PANEL_DELAY_MS`). Never key any of
  them off `busy`; the page's `busy` only arrives as `disabled`.
- The Done guard warns, never blocks; don't make Done itself the second click.
- Three speaker treatments stay distinct (student bubble right, Apollo bubble
  left, Hoot aside outlined with label + sublabel); the split is a product
  requirement.
- One live region: the `Transcript` status. The wait row body is `aria-hidden`.

## Related
[chat-dock.md](chat-dock.md), [api-client.md](api-client.md),
[grading-progress.md](grading-progress.md), [session-page.md](session-page.md),
`shared-ui/chat-kit`, `shell/feature-flags`, `shell/sse-reader`.
