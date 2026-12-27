---
doc: apollo/session-page
description: Apollo session page orchestrator (ApolloPageClient) and its layout
owns:
  - app/apollo/page.tsx
  - app/apollo/ApolloPageClient.tsx
related: [apollo/api-client, apollo/ladder, apollo/chat, apollo/chat-dock, apollo/top-bar, apollo/problem-panel, apollo/session-layout, apollo/report-panel, apollo/coverage-celebrations, apollo/error-surface, shared-ui/ui-primitives, shell/feature-flags]
last_verified: 2026-12-28
stub: false
---

# Apollo session page

Monolith-hub for the teaching-session screen.

## Interface
- `app/apollo/page.tsx` — trivial server component wrapping `ApolloPageClient` in
  `<Suspense>` (required because the client uses `useSearchParams`).
- `app/apollo/ApolloPageClient.tsx` (`"use client"`) — the orchestrator; no
  exported symbols.

## Data flow
Reads `?session=` (missing ⇒ renders `ApolloBrowse` with `?class=` or null,
which then opens on its Courses page; `pickerTarget(searchParams)` is passed as
its `target`, see [browse.md](browse.md)). GETs `getSessionState` and forwards each
history turn's `intent` and `aside` payload straight through to `ApolloChat`'s
`initialMessages` (reloaded reference asides keep their sources), plus
`state.ask_hoot_available ?? false` as `askHootAvailable` and
`initialCoverage={readGradedCoverage(state)}` so the coverage meter and Done
guard survive a reload. A non-blocking `getStudentProgressDetailed(classId)`
is fired **in parallel** with `getSessionState`, each with its own handler
(session error → `ApolloErrorSurface`; progress error → silent
`setProgress(null)`). Do not fold them into a `Promise.all`.

Layout: `.shell.apollo-session > .main.apollo-main[data-apollo-level]`
([session-layout.md](session-layout.md)): `ApolloTopBar` (running head =
stage name (stages other than 4), humanized concept id, difficulty; actions = "Start over", which moves into the
menu below 680px via `mobileActions`), `ApolloProblemPanel` (a pane beside the
conversation, or a bar above it), then one stage cell where chat and report
cross-fade (`AnimatePresence`, keys include `attemptNonce`). There is no
knowledge/"Understanding" panel (removed at the owner's request).
`ApolloCoverageCelebrations` is mounted once and portals into the top bar
and dock. Loading is `<WaitLine text="Loading session…">`; the ended view
shows a sleeping owl, "Session ended", and a button to `/apollo` under
`APOLLO_ONLY` ("Browse problems") or `/` ("Return to Hoot").

"Problems" in the top bar and every "Back to problems" go to this concept's list
(`pickerHref` with the session's concept and difficulty; no level, so each
problem keeps Hoot's suggestion).

`closeProblem` calls the panel's `close()` handle: views get it as
`onConversationAction` and call it first thing when the student sends or
submits, and the page calls it (in a microtask) when a report arrives. `app/apollo/page.tsx` exports a `viewport` with
`interactiveWidget: "resizes-content"`.

Done path: "I'm done teaching" → `finishTeaching(sessionId)` **or** chat-detected
`intent_executed` (`onDoneFromChat`) → swaps chat for `ApolloReportPanel` and
re-fetches progress. From the report: "Try again from scratch" →
`retryProblem`; "Next problem" → `nextProblem`; "End session" → `endSession`
(→ `/apollo?class=` browse, or the ended screen without a class id). "Start
over" → `restartProblem` behind a `window.confirm`.

Session-action errors (`error` from Done/Start over/retry/next/end) never
add a grid row: with the chat up they go to `ApolloChat` as `pageError`; over
the report they render `compact` in `.apollo-stage-error`, floating at the
top of the stage.

## Stages
`stage = sessionStage(state)` (missing = 4). `.apollo-stage-wrap` holds
`ApolloLadderView` ([ladder.md](ladder.md)) with the chat/report block as its
children. For stages other than 4: no "Start over" (bar or menu), no
celebrations, no `ApolloChat` or report panel (so retry, next and restart are
unreachable), and the stage name leads the running head.
- `reload()` re-reads the snapshot; `onProgressChanged` refetches progress.
  Both drop an answer for a session or class no longer open, and both are
  stable per session / class.
- `startStage()` uses `startStageFromSnapshot`, then replaces the URL; a
  failure goes to `error`. It does nothing once the session has changed.
- An ended session with a `recap` or `report` shows the live layout. Otherwise
  the ended view shows `closed.reason` in place of its fixed sentence.

## Invariants & gotchas
- **CRITICAL:** a changed `?session=` is a **hard state boundary** — the load
  effect clears all prior session/report/celebration state, ignores
  superseded fetches (`cancelled` flag), and keeps the loading surface until
  `loadedSessionId === sessionId`, so a completed attempt's grade can never
  leak into a newly selected problem.
- Owns **per-attempt coverage dedup/reset** (by `node_id` AND normalized
  `display_name`): pops clear after `CELEBRATION_MS`; the checklist persists
  for the attempt. Retry / next / restart are **fresh-attempt boundaries** and
  clear pops, `coveredTopics`, and BOTH dedup refs.
- `ApolloChat` is keyed by `attemptNonce`, bumped on those same three paths, so
  a fresh attempt **remounts** the chat (`initialMessages` seeds `useState`
  once and never resyncs).
- Passes `state.search_space_id` to `ApolloChat` as `courseId`, for Sketch and Talk
  ([composer-inputs.md](composer-inputs.md)).
- Passes `busy` to `ApolloChat` as `disabled` only (also raised by "Start
  over"). A **separate** `grading` flag (set only around `finishTeaching`,
  cleared in the same `finally`, reset on the session boundary) is the chat's
  "a grade is running" signal. Don't re-add a `busy` prop.
- `data-apollo-level={level}` stays on `.main` for level theming.
- `state.phase` is **not** branched on — view selection is stage, report-state
  and `status==='ended'`.

## Env flags
`NEXT_PUBLIC_APOLLO_ONLY` (via `shell/feature-flags.md`).

## Related
- [api-client.md](api-client.md), [chat.md](chat.md), [chat-dock.md](chat-dock.md),
  [feature-flags.md](../shell/feature-flags.md).
