---
doc: apollo/browse
description: ApolloBrowse courses → concepts → problems picker and its ApolloSidebar
owns:
  - components/apollo/ApolloBrowse.tsx
  - components/apollo/ApolloSidebar.tsx
  - app/styles/apollo-browse.css
related: [apollo/api-client, apollo/top-bar, apollo/session-page, shell/app-chrome, shared-ui/owl, shared-ui/ui-primitives, shared-ui/wait-line, shared-ui/math-markdown]
last_verified: 2026-12-06
stub: false
---

# ApolloBrowse + ApolloSidebar

The standalone courses → concepts → difficulty → problem picker at `/apollo`
and `/apollo?class=N` (no Hoot transcript, no LLM inference), organised like
the Hoot home: a sidebar plus card pages in the main column.

## Interface
- default `ApolloBrowse({classId | null, onStarted(sessionId)})`.
- default `ApolloSidebar({classes, classId, concepts, conceptId, view,
  onOpenCourses, onProgress?, onAskHoot?, onSelectClass(id),
  onSelectConcept(id), onViewAllConcepts, open, onClose})`.

## Data flow
`ApolloBrowse` fetches `listMyClasses` once, `listConcepts` per course and
`listProblems` per concept/difficulty, and renders `.shell.apollo-browse`:
`ApolloSidebar` + `.main` (`ApolloTopBar hideClassSwitcher` with the sidebar
toggle / `.scroller > .folio`). One keyed view at a time (`VIEW_SWAP`):
- **courses** (no `classId`, or "Courses" pressed): `h1` "Courses" and a
  `ui/Cards` grid, one card per course (the current one marked). A card or
  sidebar course row does `router.push('/apollo?class={id}')`; the current
  course just returns to its concepts.
- **concepts** (a course, no concept): `Owl pose="wave2"`, "What are we
  teaching today?", "Pick a concept from {course}." and a card per concept
  (`MathMarkdown kind="authored"` titles).
- **problems** (a concept): a "← {course}" chrome link back to the concepts,
  the `display_name` as a `.t-display` title, `ui/SegmentedControl` of
  difficulties whose panel holds the problem list, and "Surprise me" (starts
  with no `problemId`). Each entry is one line (`.apollo-browse__line`): the
  problem text (`kind="authored"`) is a `<button>` stretched over the whole
  line (sr-only "Start teaching:" prefix; `aria-busy` + a "Starting…" label
  while starting) → `startSession` then `onStarted(session_id)`; the band
  chip or "Tried" sits at the right end, then an arrow shown on hover/focus.
Loading states are `WaitLine`s ("Loading courses…", "Loading concepts…",
"Loading problems…").

`ApolloSidebar` wraps `ui/Sheet side="left"` (title "Courses and concepts")
around `shell/SideNav`: actions ("Courses", "My progress" with a course, "Ask
Hoot" unless `APOLLO_ONLY`), "Your courses" (current marked), and "Concepts"
(the current course's first 10, "View all N" → the concepts page; the open
concept is `aria-current` in the problems view). Fold state persists under
`apollo_rail_folded_v1`.

## Invariants & gotchas
- **A course is a state boundary:** when `classId` changes the effect clears
  concepts, the selected concept, problems and the Courses overlay, and
  ignores a superseded `listConcepts`.
- The sidebar follows `sidebarOpen` (null until mounted, then open at ≥1200px
  and closed as a sheet, so it never animates open on load); selections close
  it only in sheet mode (`sheetIsModal()`).
- Problem statements longer than `PREVIEW_CHARS` (180) are clamped to two
  lines and get an accessible "Show full problem"/"Show less" `.link--ui`
  under the line (`aria-expanded`, `aria-controls`); the clamp is CSS, never
  `.slice`. Open state resets when
  concept/difficulty changes.
- **Grade display is band-only.** `resolveBand(p.grade)` → `bandLabel` text in
  a `.chip[data-grade={bandColorKey(band)}]`; the letter and score are
  **never** rendered or used as a fallback. Chip copy: `aria-label`
  "Your best result for this problem: {Band}", `title`
  "Your best result: {Band}". No band → the plain "Tried" label.
- **Feedback on chip click:** with a non-empty `grade.feedback` the chip is a
  `<button>` (`aria-expanded`/`aria-controls`, raised above the line's
  stretched target so it does not start a session) toggling an in-entry panel —
  "Your feedback" label + `MathMarkdown kind="model"` behind a 2px grade-family
  rule; open state in `openFeedbackIds`. Otherwise the chip is a static `<span>`.
- `apollo-browse.css` maps grade keys to families; it never re-derives a colour
  from a score.

## Related
- [api-client.md](api-client.md), [top-bar.md](top-bar.md), `shared-ui/owl`,
  `shared-ui/ui-primitives`, `shared-ui/wait-line`.
