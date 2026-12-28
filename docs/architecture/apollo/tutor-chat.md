---
doc: apollo/tutor-chat
description: ApolloTutorChat, the practice view for stages 1 to 3, its recap panel, turn client, failure rules and proxies
owns:
  - components/apollo/ApolloTutorChat.tsx
  - components/apollo/ApolloStepList.tsx
  - components/apollo/ApolloRecapPanel.tsx
  - app/styles/apollo-tutor.css
  - app/styles/apollo-recap.css
  - lib/apollo/practiceApi.ts
  - lib/apollo/tutorStream.ts
  - lib/apollo/tutorTurn.ts
  - lib/apollo/tutorHelp.ts
  - app/api/apollo/sessions/[id]/practice/turn/route.ts
  - app/api/apollo/sessions/[id]/practice/turn/stream/route.ts
related: [apollo/ladder, apollo/session-page, apollo/session-proxies, apollo/exam-view, apollo/error-surface, apollo/composer-inputs]
last_verified: 2026-12-29
stub: false
---

# Practice view (stages 1 to 3)

The screen for Walkthrough, Guided and Coached, in place of `ApolloChat`.

## Interface
default `ApolloTutorChat(props: ApolloStageViewProps)` (see [ladder.md](ladder.md)).
It renders `state.practice`, `state.messages` and `state.recap`; a turn's
response or error body wins only while its `practice.rev` is newer than the
snapshot's. It passes `startStage` and `busy` to the recap and does not use `onEnd`.

**The view.** The `apollo-stage apollo-chat` layout: the steps, the
transcript, then the composer (`enterSends`). `ApolloStepList` renders `stepList` (name and
Current, Done, Shown or To do, never a score; Guided gets every step from the
start; the current step adds "1 try" or "2 tries" when the view sends `misses`,
which Coached cannot show because it lists no current step) twice and CSS shows one: on a wide screen portalled under the problem
(`PROBLEM_ASIDE_ID`), on a narrow one as a line stuck over the transcript that
opens the list. Each copy scrolls its own list to the current step, also when the list is resized; the wide copy also tells the pane how tall it must stay to show that step whole (`--current-step-fits`). The three stages share this
component and `ApolloLadderView` keys it by session id, so a drop down a stage
keeps the draft. In the composer's action row Send stays on the right, also when
the row wraps on a phone.
Hoot's rows are `MathMarkdown kind="model"` with `SourceNotes`; the student's
are `kind="plain"`. Rows are keyed by speaker and count, so the wait row and the
reply that replaces it are one row. The composer is disabled until
`practice.opened`, while a send is running and while `practice.in_flight`.

- **Open.** Sent once per mount when not opened and nothing is in flight (a ref
  guards React's double effect).
- **Poll.** While `in_flight`, or after a failed re-read, the view calls
  `reload()` every 3 seconds.
- **Scroll.** Pinned to the bottom, except that an arriving Hoot reply taller
  than the transcript is scrolled to its first line. A reload opens at the
  bottom.
- **Finish.** `practice.finished` hides the steps and composer and shows
  `ApolloRecapPanel` under the transcript. `onProgressChanged` fires once, only
  if the attempt finished while the view was up.
- A closed, unfinished session is the page's ended view, not this one.
**`ApolloRecapPanel({recap, state, startStage, busy, onBackToProblems})`**: stage name (the heading
takes focus on arrival through `focusHeading`), each step's
outcome in words (its copy says "level", never "stage"), mistakes to watch, XP (with the `Meter` when the recap has
`progress`, and a line when `repeat`), the recommendation's reason.

The primary button, "Start {stage}", starts the level one up from `recap.stage`
through `startStage`, on the problem `nextLevel` picks from the picker the panel
reads with `listProblems` (same concept and difficulty). It asks first when the
picker holds a `resume`, and reads the picker again after a failed start. No
`nextLevel`, no button.

"Choose a {stage} problem" is `router.push(pickerHref(...))` for
`recap.next.stage`, a link beside that button and the primary one without it;
when `next.ready` is false, `not_ready_reason` takes its place.
A recap whose `started_stage` differs from its `stage` says which stage it
counts as.

## Help in Guided and Coached
- A hint button (`hintControl`) and "I need more help" (`dropControl`) sit in
  the composer's `extraActions` (after Sketch and Talk; the composer is
  `ApolloComposer`, see [composer-inputs.md](composer-inputs.md)), disabled whenever the composer is, and also while
  `practice.pending` is set (a saved answer with no reply: the backend drops it
  if a hint or more help goes first). Then `helpHeld` puts "Help is off until
  your last answer gets a reply." above the composer as both buttons'
  description; the composer and "Try again" stay enabled. They send
  `hint` or `more_help` through the same `send()` as an answer; "I need more
  help" asks first with `ConfirmInline`. Walkthrough has neither.
- Focus returns to the control used, or to the composer when it is gone.
- Neither carries a message, so `draftSent` returns null and the turn cannot
  clear a draft the server never got.
- They store no student message: Hoot's row (stored `action`, or the live turn's)
  carries "You asked for a hint." or "You asked for more help." as the `Turn`
  sublabel.
- A failed one leaves no `pending` row, so there is no "Try again"; the button
  is used again.
- The composer placeholder (`composerPrompt`) asks for the plan while
  `practice.awaiting` is `plan`.

## Help controls and copy
`tutorHelp.ts` is pure like `tutorTurn.ts`, and reads everything off the
`PracticeView`: `hintControl` (label or null), `hintBudget` ("Hints: N of M
left" in the step header where there is a limit; once it is spent a disabled "No
hints left" stands where the button was), `helpHeld(practice, sending)` (that
reason, or null; null while a turn runs), `dropControl(practice,
STAGE_NAMES)` (label and confirm copy, or null), `composerPrompt` and
`stepList` (title, rows and their words).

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

The draft always stays and nothing is ever resent by the client.
`draftSent(body, after)` is what a send may later clear: nothing for a send with
no message (`retry`, `open`, `hint`, `more_help`), so it cannot erase a newer,
unsent draft. "Try again"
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
- Call `onConversationAction` when the student acts and when the recap or
  report first shows: the narrow-screen problem closes on it. For an action it is
  the first thing the handler does; from an effect it goes through
  `queueMicrotask` ([problem-panel.md](problem-panel.md)).
- The practice stages' new fetcher files AND proxy route files
  (`practice/turn`, `practice/turn/stream`) are owned here, not in
  `apollo/session-proxies`. The stream proxy must never buffer the body.
