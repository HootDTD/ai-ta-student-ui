---
doc: apollo/exam-view
description: ApolloExamView, the Exam view for stage 5
owns:
  - components/apollo/ApolloExamView.tsx
  - app/styles/apollo-exam.css
  - app/api/apollo/sessions/[id]/exam/message/route.ts
  - lib/apollo/examApi.ts
related: [apollo/ladder, apollo/session-page, apollo/session-proxies]
last_verified: 2026-12-24
stub: false
---

# Exam view (stage 5)

The screen for the Exam, in place of `ApolloChat`.

## Interface
default `ApolloExamView(props: ApolloStageViewProps)` (see [ladder.md](ladder.md)).
It is a stub: the stage name, "This stage isn't available yet." and "Back to
problems". It fetches nothing and reports `onHasConversation(false)`.
`apollo-exam.css` is empty, already imported by `globals.css`.

`sendExamMessage(sessionId, message)` in `lib/apollo/examApi.ts` posts to the
`exam/message` proxy and resolves to `{received, message: {id, turn_index,
content}}`; a refusal is an `ApolloApiError` with the backend's code. The view
does not call it yet. The `id` is the one the next snapshot gives the same row.
The Exam's Done is `finishTeaching` in `api.ts`.

## Mock backend
`routes/apollo-exam.mjs`, `fixtures/apollo-exam.mjs` and `verify/apollo-exam.mjs`
under `scripts/dev/mock/`. The Done outcome is `set?done=` (a report profile,
`fail` or `error:<code>`) and the wait is `set?grade=`. An Exam grade never
enters the Teach Apollo grade map, and no idea in its report is `unprobed`.

## Invariants & gotchas
- Call `onHasConversation` on mount and on every change: the page does not reset
  it when the session changes.
- The Exam's new fetcher files AND proxy route files (`exam/message`)
  are owned here, not in `apollo/session-proxies`.
