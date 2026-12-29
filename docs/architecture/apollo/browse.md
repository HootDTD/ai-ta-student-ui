---
doc: apollo/browse
description: ApolloBrowse courses → concepts → problems picker and its ApolloSidebar
owns:
  - components/apollo/ApolloBrowse.tsx
  - components/apollo/ApolloSidebar.tsx
  - app/styles/apollo-browse.css
  - lib/focusHeading.ts
related: [apollo/api-client, apollo/ladder, apollo/problem-levels, apollo/top-bar, apollo/session-page, apollo/exam-view, shell/app-chrome, shared-ui/owl, shared-ui/ui-primitives, shared-ui/wait-line, shared-ui/math-markdown]
last_verified: 2026-12-29
stub: false
---

# ApolloBrowse + ApolloSidebar

The standalone courses → concepts → difficulty → problem picker at `/apollo`
and `/apollo?class=N` (no Hoot transcript, no LLM inference), organised like
the Hoot home: a sidebar plus card pages in the main column.

## Interface
- default `ApolloBrowse({classId | null, onStarted(sessionId), target?})`.
  `target` is a `PickerTarget` from `lib/apollo/pickerLink.ts`
  ([exam-view.md](exam-view.md) owns the link).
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
- **problems** (a concept): a quiet "← {course}" link back to the concepts,
  then one line holding the `display_name` as a `.t-display` title, "Surprise
  me" (starts with no `problemId`) and the `ui/SegmentedControl` of
  difficulties, whose panel holds the problem list. Without stages each entry is
  a tonal row (`.apollo-browse__entry`, `.apollo-browse__line`): the problem
  text (`kind="authored"`) is a `<button>` stretched over the whole row
  (sr-only "Start teaching:" prefix; `aria-busy` + a "Starting…" label while
  starting) → `startSession` then `onStarted(session_id)`; the band chip or
  "Tried" sits at the right end. The list has no visible heading; an sr-only
  `h2` ("Pick a problem", or "Pick a problem to teach" without stages) names it
  and takes focus on a linked open.

**Layout.** The frame is 1120px (`--folio` on `.apollo-browse`); the concept's
page is one column capped at 880px. It is deliberately quiet: no rules or
boxes, and words only where they carry something. The difficulty is a frameless
segmented control whose chosen item is ink and bold against muted (no block, no
rule). Under 680px the title and the difficulty stack and a row's result drops
to a line of its own under the statement.

**Linked open** (`target`, read on mount): when the course's concepts arrive
and include `target.conceptId`, that concept and `target.difficulty` are
selected together (one `listProblems`), and `target.stage` is kept as the
`linked` level until the concept changes. Then the link is spent. An unknown
concept leaves the concept cards. A linked list scrolls into view and its prompt
takes focus.

**`focusHeading(node)`** (`lib/focusHeading.ts`, also used by the recap) moves
focus to a heading for screen readers. It shows the focus box only when the last
input was a key: `:focus-visible` alone also matches after a page load and after
typing in a text box.

**Stages** (only when `listProblems` returns a `stages` key; without it the
page and its requests are as above). `ladder` state holds that payload and the
linked level.
- Above the list: `ApolloLadderPicker` ([ladder.md](ladder.md)), shown whenever
  the list has rows, then the open-elsewhere line when it applies. It stands at
  `pickLevel(picker, chosen, linked)` and only sets what each row starts.
  `chosen` is the student's own setting: it outlives concept and difficulty
  changes and is kept per course in `sessionStorage` (`apollo-level-{classId}`),
  so returning from a session finds it where it was left. Storage that refuses
  just means the slider starts from the suggestion.
- The list is `ApolloProblemLevels` over `problemRows`, or the empty notice; see
  [problem-levels.md](problem-levels.md). A "See {difficulty} problems" link
  moves focus to that difficulty's tab.
- No "Surprise me": every start picks a problem and sends the stage.
- A start refused with `stages_not_enabled`, `stage_not_available`,
  `problem_already_practiced`, `step_script_unavailable`, `problem_not_found` or
  `no_matching_concept` (shown with the `problem_not_found` copy) scrolls to the
  notice and reloads the list once.

Loading states are `WaitLine`s ("Loading courses…", "Loading concepts…",
"Loading problems…").

`ApolloSidebar` wraps `ui/Sheet side="left"` (title "Courses and concepts")
around `shell/SideNav`: actions ("Courses", "My progress" with a course, "Ask
Hoot" unless `APOLLO_ONLY`), "Your courses" (current marked), and "Concepts"
(the current course's first 10, "View all N" → the concepts page; the open
concept is `aria-current` in the problems view). Fold state persists under
`apollo_rail_folded_v1`.

## Invariants & gotchas
- A superseded `listProblems` response is ignored.
- "Surprise me" follows `latestList` (the course of the latest list and whether
  it carried stages), not `ladder`. It is disabled until the course's first list
  arrives and stays disabled if that request fails, because a start with no
  stage would end an open session. On a course with stages it is then hidden,
  also while a later list loads or after it fails (and from the start for a link
  with a stage).
- Manual checks (the mock cannot fail or stall the list; block
  `/api/apollo/problems` in devtools): the button is disabled with the request
  blocked. With the mock and `set?stages=4`, it is gone once a list shows.
- **A course is a state boundary:** when `classId` changes the effect clears
  concepts, the selected concept, problems and the Courses overlay, and
  ignores a superseded `listConcepts`.
- The sidebar follows `sidebarOpen` (null until mounted, then open at ≥1200px
  and closed as a sheet, so it never animates open on load); selections close
  it only in sheet mode (`sheetIsModal()`).
- Without stages, problem statements longer than `PREVIEW_CHARS` (180) are clamped to two
  lines and get a chevron icon button (`MoreButton`) right after the text (`aria-label` and
  `title` "Show full problem"/"Show less", `aria-expanded`, `aria-controls`;
  raised above the row's stretched target); the clamp is CSS, never `.slice`.
  Open state resets when concept/difficulty changes.
- A row without stages shows no "Start" at rest. A "→" appears at its right end under a
  pointer or keyboard focus (never on touch or under 680px); the row's tint
  also lifts on hover.
- **Grade display is band-only** (rows without stages). `resolveBand(p.grade)` → `bandLabel` text in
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
