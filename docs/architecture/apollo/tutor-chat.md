---
doc: apollo/tutor-chat
description: ApolloTutorChat, the practice view for stages 1 to 3
owns:
  - components/apollo/ApolloTutorChat.tsx
  - app/styles/apollo-tutor.css
  - app/styles/apollo-recap.css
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

## Invariants & gotchas
- Call `onHasConversation` on mount and on every change: the page does not reset
  it when the session changes.
- The practice stages' new fetcher files AND proxy route files
  (`practice/turn`, `practice/turn/stream`) are owned here.
