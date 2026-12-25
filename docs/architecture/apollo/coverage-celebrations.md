---
doc: apollo/coverage-celebrations
description: ApolloCoverageCelebrations running-head roll and covered-topics checklist portals
owns:
  - components/apollo/ApolloCoverageCelebrations.tsx
related: [apollo/session-page, apollo/chat-dock, apollo/api-client, shell/app-chrome]
last_verified: 2026-12-24
stub: false
---

# ApolloCoverageCelebrations

Covered-topic feedback, rendered through two portals so the component can stay
mounted in the session page with the same props.

## Interface
default `ApolloCoverageCelebrations({celebrating, covered})`, both
`CoverageCelebration[]`; `CoverageCelebration = {eventId: number,
displayName: string}` (type exported here). Also exports `useElementById(id)`,
the portal-target lookup the tutor's step list reuses.

## Data flow
- `celebrating` → portalled into `#running-head` (`shell/app-chrome`): an
  `aria-live="polite"` `.apollo-coverage-pops` whose `RollingLine` reads
  (`data-active` while a pop shows: that, not the pop's presence, hides the running-head title, so the pop
  can exit — opacity 0 / y 100%, `DUR.roll` — while the title rolls back in)
  "Topic covered — {name}". Several pending items roll every 1200 ms. No toast,
  burst or drawn check.
- `covered` → portalled into `#coverage-list` (the dock checklist from
  `ApolloFinishLine`, [chat-dock.md](chat-dock.md)): "Topics covered" label and
  one folding `li` per concept with an `aria-hidden` `.mark`.
- Portal targets are looked up via `useSyncExternalStore` over a body
  `MutationObserver`, because they come and go (chat remounts per attempt; the
  report replaces the dock). A missing target renders nothing.

## Invariants & gotchas
- **Dedup (by `node_id` AND normalized `display_name`) and per-attempt reset
  are owned by `ApolloPageClient`** (fed from `ChatResponse.covered_topics` via
  the chat's `onCoverageSnapshot`); the parent removes each pop after
  `CELEBRATION_MS` (3600 ms, `lib/motion.ts`).
- The checklist is only visible while the dock is (not during the report).

## Related
- [session-page.md](session-page.md), [chat-dock.md](chat-dock.md),
  [api-client.md](api-client.md).
