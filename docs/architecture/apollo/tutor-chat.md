---
doc: apollo/tutor-chat
description: ApolloTutorChat, the practice view for stages 1 to 3, its recap panel, turn client, failure rules and proxies
owns:
  - components/apollo/ApolloTutorChat.tsx
  - components/apollo/ApolloRecapPanel.tsx
  - app/styles/apollo-tutor.css
  - app/styles/apollo-recap.css
  - lib/apollo/practiceApi.ts
  - lib/apollo/tutorStream.ts
  - lib/apollo/tutorTurn.ts
  - lib/apollo/tutorHelp.ts
  - app/api/apollo/sessions/[id]/practice/turn/route.ts
  - app/api/apollo/sessions/[id]/practice/turn/stream/route.ts
related: [apollo/ladder, apollo/session-page, apollo/session-proxies, apollo/exam-view, apollo/error-surface]
last_verified: 2026-12-24
stub: false
---

# Practice view (stages 1 to 3)

The screen for Walkthrough, Guided and Coached, in place of `ApolloChat`.

## Interface
default `ApolloTutorChat(props: ApolloStageViewProps)` (see [ladder.md](ladder.md)).
It renders `state.practice`, `state.messages` and `state.recap`; a turn's
response or error body wins only while its `practice.rev` is newer than the
snapshot's. It does not use `startStage`, `onEnd` or `busy`.

**The view.** The `apollo-stage apollo-chat` layout: the steps reached (name and
Current, Done or Shown, never a number), the transcript, then the composer.
Hoot's rows are `MathMarkdown kind="model"` with `SourceNotes`; the student's
are `kind="plain"`. Rows are keyed by speaker and count, so the wait row and the
reply that replaces it are one row. The composer is disabled until
`practice.opened`, while a send is running and while `practice.in_flight`.

- **Open.** Sent once per mount when not opened and nothing is in flight (a ref
  guards React's double effect).
- **Poll.** While `in_flight`, or after a failed re-read, the view calls
  `reload()` every 3 seconds.
- **Finish.** `practice.finished` hides the steps and composer and shows
  `ApolloRecapPanel` under the transcript. `onProgressChanged` fires once, only
  if the attempt finished while the view was up.
- A closed, unfinished session is the page's ended view, not this one.
**`ApolloRecapPanel({recap, state, onBackToProblems})`**: stage name, each step's
outcome in words, mistakes to watch, XP (with the `Meter` when the recap has
`progress`, and a line when `repeat`), the recommendation's reason. The primary
button is `router.push(pickerHref(...))` for `recap.next.stage` (the picker
starts the session, not this panel); when `next.ready` is false,
`not_ready_reason` takes its place.
Not built (Guided, Coached): hint and drop-down buttons go in `Composer`'s
`extraActions`; the plan prompt comes from `practice.awaiting`.

## Help controls and copy
`tutorHelp.ts` is pure like `tutorTurn.ts`, and reads everything off the
`PracticeView`: `hintControl` (label or null), `dropControl(practice,
STAGE_NAMES)` (label and confirm copy, or null), `composerPrompt` and
`stepList` (title, rows and their words). The view does not use it yet.

## The turn
`sendTurn(sessionId, {action, message?, rev}, handlers)` in `tutorStream.ts`
picks the streamed route or the blocking one (`sendPracticeTurn` in
`practiceApi.ts`) with `apolloTurnStreamingEnabled()`. Both resolve to
`{reply: {id, content, citations}, practice, recap?}` and throw
`ApolloApiError`. `action` is `open`, `answer`, `hint`, `more_help` or `retry`;
`rev` is the `practice.rev` last seen.

The stream's frames are `received` (the message is stored), `working`
(`stage`, `message`), `reply` (once, after the commit), then `complete` or
`error`. Only the streamed path calls the handlers. A stream that ends with no
terminal frame throws `TutorStreamInterruptedError`.

## After a failed turn
`tutorTurn.ts` is pure (type imports only, so node tests load it).
`failurePlan(error, fresh?, action?)` returns `{practice?, recap?, reread, showError,
retry}`:

| Error | Plan |
|---|---|
| `practice_finished` | view and recap from the body, no error line |
| `practice_turn_conflict` or `practice_turn_in_progress` on `open` | re-read, no error line (another request opened first) |
| `practice_turn_conflict` | view from the body, then re-read |
| `practice_turn_in_progress`, `session_closed`, `problem_withdrawn`, `step_script_changed` | re-read |
| `tutor_unavailable`, a lost connection, a codeless 5xx | re-read, then "Try again" |
| anything else | show it |

The draft always stays and nothing is ever resent by the client. "Try again"
exists only when the plan is built with the re-read view (a failed turn raises
the rev, and the error does not carry it): `{action: "retry"}` when `pending`
is set, `{action: "open"}` when not opened, else none (the message never
arrived). `shouldPoll(practice)` is `practice.in_flight`: wait and re-read.
`serverHasMessage(messages, sent, after)` says when the draft may be cleared.
`tryAgain(view)` is the same rule without an error: the view also offers it after
a page load that finds a `pending` message with no turn running. The view hides
`practice_turn_in_progress` once the turn has ended.

## Mock backend
`scripts/dev/mock/{routes,fixtures,verify}/apollo-practice.mjs`; the route
file's header lists the magic words.

## Invariants & gotchas
- Sending disables the textarea and drops focus; the view gives it back.
- Call `onHasConversation` on mount and on every change: the page does not reset
  it when the session changes.
- The practice stages' new fetcher files AND proxy route files
  (`practice/turn`, `practice/turn/stream`) are owned here, not in
  `apollo/session-proxies`. The stream proxy must never buffer the body.
