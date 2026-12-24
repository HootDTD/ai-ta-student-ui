---
doc: apollo/exam-view
description: ApolloExamView, the Exam view for stage 5
owns:
  - components/apollo/ApolloExamView.tsx
  - app/styles/apollo-exam.css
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

## Invariants & gotchas
- Call `onHasConversation` on mount and on every change: the page does not reset
  it when the session changes.
- The Exam's new fetcher files AND proxy route files (`exam/message`)
  are owned here.
