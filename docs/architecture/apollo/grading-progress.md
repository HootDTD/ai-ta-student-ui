---
doc: apollo/grading-progress
description: ApolloGradingProgress staged Done wait
owns:
  - components/apollo/ApolloGradingProgress.tsx
related: [apollo/chat, apollo/chat-dock, apollo/session-page, apollo/exam-view, shared-ui/wait-line]
last_verified: 2026-12-24
stub: false
---

# Apollo grading progress

The staged wait between "I'm done teaching" and the report (study-prep design
spec B.2, 2026-08-23). Grading blocks 6-20s; the old UI was a bare spinner.

## Interface
- default `ApolloGradingProgress({ stages? })` — **mount/unmount is the whole
  control API**: the caller renders it only while a grade is in flight, so the timers
  start with the request and are cleared on unmount. Nothing to "stop", and no
  stage state that can survive into the next attempt.
- `stages` changes wording only, default `GRADING_STAGES`. It is an effect
  dependency: pass a module constant.
- named `GRADING_STAGES: readonly GradingStage[]` (`{id, label, atMs}`),
  `EXAM_GRADING_STAGES` (same ids and times; the second label is "Checking each
  idea…") and
  `GRADING_PANEL_DELAY_MS` — the pre-render grace, in ms.

## Data flow
Client-only: it never calls the backend and never sees the `DoneResponse`. One
`setTimeout` per stage is armed on mount at `max(stage.atMs,
GRADING_PANEL_DELAY_MS)` and fires `setStage(i)` — four timers, five renders
(the t=0 mount of the empty live region, then one per stage),
deliberately not a 250ms elapsed-time ticker (~80 renders over a long grade).

Schedule, shaped to the measured `POST /done` spread (p50 ~8s, tail past 20s):
0ms "Reading your explanation…", 2500ms "Checking what Apollo understood…",
6500ms "Scoring each topic…", 12000ms "Writing your feedback…" — the last is
**terminal** and holds for however long the request takes.

Markup is a fragment of two siblings. First, the visually-hidden
`<p class="apollo-grading__live sr-only" role="status">` — mounted at t=0,
holding **only** the active label. Second, once past the grace delay, a shared
`WaitLine` (`shared-ui/wait-line`) rendered as `div.row.wait.apollo-grading`
in the dock: label "Grading in progress", the active label as the rolling
sentence, a trail of the reached stages' participles (`GRADING_TRAIL`), the
note "Usually 10–20 seconds. Your report opens on its own — no need to
refresh.", and `externalStatus` so WaitLine adds no second live region. The
flying owl's wing cycle is the only continuous motion. `data-stage={active.id}`
on the row styles nothing — it is deliberately kept as the **QA/automation
hook**: the visuals are `aria-hidden`, so it is the only stable programmatic
handle on which stage is active. Keep it in sync with `GRADING_STAGES[].id`.

## Invariants & gotchas
- **Never claims completion.** Labels stay present-progressive; a passed
  stage only stays in the trail as a word (no checkmark); there is no
  percentage or determinate bar. Only the arriving response ends the wait — a
  client clock must never imply the grade itself is finished.
- **The reveal is the parent's.** This component has no completion branch at
  all: `setReport` swaps the chat for `ApolloReportPanel`, which unmounts it.
  A response landing at 1s and one landing at 25s take the identical path, so
  "jump straight to the report whenever it lands" is structural, not timed.
- **Mount sites.** The Exam view ([exam-view.md](exam-view.md)) passes
  `EXAM_GRADING_STAGES`. `ApolloChat` renders it on
  `showGradingPanel = grading || turn.grading`: the clicked-Done request
  (parent-owned `grading`, [session-page.md](session-page.md)) and an *auto-done*
  turn, whose stream announces `working(grading)` after it has already released
  Apollo's reply ([chat.md](chat.md)). The auto-done case is why grading is no
  longer synonymous with "the Done button was pressed" — the student reads the
  reply while this panel narrates the grade behind it. Every site is pure
  mount/unmount; the one prop changes wording, never behaviour.
- **`GRADING_PANEL_DELAY_MS = 600` is load-bearing** for "a fast grade must not
  flash a stage sequence": below it no visible row renders (only the empty
  sr-only live region) and the composer stays (ApolloChat's `useGraceElapsed`
  mirrors the same constant before swapping the dock). Stages advance on wall-clock,
  so a <2s grade can only ever reach stage 0 — a strobe through four labels is
  unreachable by construction.
- **Driven by `grading`/`turn.grading`, never `busy`.** `ApolloPageClient` also
  raises `busy` for "Start over"; keying this off `busy` would narrate a grade
  during a restart.
- **The live region holds the label and nothing else** — and that is a
  correctness requirement, not tidiness. `role="status"` implies
  `aria-atomic="true"`, so the region is re-read IN FULL on every mutation:
  with the label and the "Usually 10–20 seconds" note inside it, all three
  stage advances would re-announce the whole box. Never move `role="status"`
  onto the visible row, and never add content to the live `<p>`.
- **The live `<p>` mounts at t=0, empty, and is only ever mutated.** A live
  region inserted already populated is skipped by most screen readers, so
  mounting it with the panel at the 600ms mark would silently drop stage 0.
  This is why the component returns a fragment and renders something from the
  very first frame instead of `null`.
- The visual sentence and trail are `aria-hidden`: it is repeated context for a sighted
  reader, and re-reading them on every advance is noise.
- Reduced motion is covered globally (`base.css` reset + `MotionRoot`); the
  owl shows its still hover frame.
- No grading semantics live here. It cannot change, delay, or short-circuit
  the Done request; deleting it would only restore the bare spinner.

## Related
- [chat.md](chat.md) and [exam-view.md](exam-view.md) — the mount owners;
  [session-page.md](session-page.md) — owns the clicked-Done `grading` state;
  `shared-ui/wait-line`.
