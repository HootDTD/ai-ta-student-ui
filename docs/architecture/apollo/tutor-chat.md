---
doc: apollo/tutor-chat
description: ApolloTutorChat, the practice view for stages 1 to 3, its turn client, failure rules and proxies
owns:
  - components/apollo/ApolloTutorChat.tsx
  - app/styles/apollo-tutor.css
  - app/styles/apollo-recap.css
  - lib/apollo/practiceApi.ts
  - lib/apollo/tutorStream.ts
  - lib/apollo/tutorTurn.ts
  - app/api/apollo/sessions/[id]/practice/turn/route.ts
  - app/api/apollo/sessions/[id]/practice/turn/stream/route.ts
related: [apollo/ladder, apollo/session-page, apollo/session-proxies]
last_verified: 2026-12-24
stub: false
---

# Practice view (stages 1 to 3)

The screen for Walkthrough, Guided and Coached, in place of `ApolloChat`.

## Interface
default `ApolloTutorChat(props: ApolloStageViewProps)` (see [ladder.md](ladder.md)).
It is a stub: the stage name, "This stage isn't available yet." and "Back to
problems". It fetches nothing and reports `onHasConversation(false)`.
`apollo-tutor.css` and `apollo-recap.css` are empty, already imported by
`globals.css`.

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
`failurePlan(error, fresh?)` returns `{practice?, recap?, reread, showError,
retry}`:

| Error | Plan |
|---|---|
| `practice_finished` | view and recap from the body, no error line |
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

## Mock backend
`routes/apollo-practice.mjs` (its header lists the magic words),
`fixtures/apollo-practice.mjs` and `verify/apollo-practice.mjs` under
`scripts/dev/mock/`.

## Invariants & gotchas
- Call `onHasConversation` on mount and on every change: the page does not reset
  it when the session changes.
- The practice stages' new fetcher files AND proxy route files
  (`practice/turn`, `practice/turn/stream`) are owned here, not in
  `apollo/session-proxies`. The stream proxy must never buffer the body.
