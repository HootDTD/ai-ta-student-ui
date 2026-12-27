---
doc: apollo/ladder
description: Apollo stages, their wire types, stage error copy, the stage picker and starting a stage session and picking the view by stage
owns:
  - lib/apollo/stages.ts
  - lib/apollo/stageErrors.ts
  - lib/apollo/stageStart.ts
  - components/apollo/ApolloLadderPicker.tsx
  - components/apollo/ApolloLadderView.tsx
  - app/styles/apollo-ladder.css
related: [apollo/api-client, apollo/browse, apollo/error-surface, apollo/session-page, apollo/tutor-chat, apollo/exam-view]
last_verified: 2026-12-26
stub: false
---

# Apollo stages

Five stages of one problem: 1 Walkthrough, 2 Guided, 3 Coached (practice, with
Hoot), 4 Teach Apollo, 5 Exam. The backend owns every rule; the UI renders what
it is sent. A payload with no `stages` / `stage` key is a course with stages off.

## Interface

**`stages.ts`** (type imports only, so node tests load it):
- `ApolloStage`, `STAGE_NAMES`, `STAGE_DESCRIPTIONS`.
- Wire types: `StagePicker` (`listProblems().stages`: `available`,
  `recommended`, `finished`, `offered`, `done`, `started`, `grades`, `empty?`,
  `resume?`), `StageResume`, and on the session snapshot `StageClosed`
  (`closed`), `PracticeView` (`practice`; `in_flight` is true while a turn runs,
  absent reads as false), `StageRecap` (`recap`),
  `ExamSnapshot` (`exam`), `ExamReport` (`report`, with the optional `number_note`).
- `sessionStage(state)`: `state.stage`, else 4.
- `visibleProblems(problems, picker, stage)`: the codes in `offered[stage]`, in
  backend order.
- `stageMark(picker, stage, code)`: `grade` (stages 4 and 5 only), else
  `finished`, else `tried`, else `null`.
- `nextLevel(picker, stage)`: `{stage, problemId}` for the recap's one-level-up
  button, or null when that level is not served, offers nothing, or only
  problems already finished at it. It prefers a problem not worked at any level.
- `initialStage(picker, selected?)`: `selected` while the course still serves
  it, else the recommended stage.
- `showsEndedView(state)`: ended with no `recap` and no `report`.
  `endedSentence(state)`: `closed.reason`, else the fixed sentence.
- `ApolloStageViewProps`: what every stage view is given (`sessionId`, `state`,
  `reload`, `startStage`, `onEnd`, `onBackToProblems`, `onConversationAction`,
  `onProgressChanged`, `busy`, `error`, `onDismissError`).

**`ApolloLadderView({stage, children, ...ApolloStageViewProps})`**: the only
place that picks a view by stage. Stages 1 to 3 render `ApolloTutorChat`, stage
5 `ApolloExamView`, each keyed by `sessionId`. Stage 4 renders `children`, the
Teach Apollo chat and report. [session-page.md](session-page.md) supplies the
props.

**`ApolloLadderPicker({picker, stage, onChange, disabled?})`**: the stage as
a slider the student sets, not a category of problems or a record of progress.
A native `input[type=range]` over the indexes of `picker.available`
(`aria-valuetext` the stage's name, `aria-describedby` the description),
labelled "Choose your level": a thick groove, a notch per stage, a large knob
(a thin line with dots read as a progress tracker). The input's own thumb is
invisible; the knob is a span at `--pos` that follows the pointer through a
drag and glides to the chosen stage. It is the only sign of the choice: no
finished or recommended marks (`finished`, `recommended.reason`, `harder` are
unused); it just starts on the recommendation. Under the notches: `aria-hidden`
name buttons, then the stage's description. One stage: no slider. See [browse.md](browse.md).

**`stageErrors.ts`** (no imports): `STAGE_ERROR_CODES` (the backend's stage
`error_code` strings), `StageErrorCode` (those plus the client-only
`stage_echo_mismatch`), `isStageErrorCode`, `stageErrorTitle(code)`,
`stageErrorDetail(code, extra)`,
`transportDetail(error, unsent)` (see [error-surface.md](error-surface.md)). Every code has its own copy. Only
`tutor_unavailable` reads `extra`: `student_message` null means nothing was
saved.

**`stageStart.ts`**: `startStageFromSnapshot(state, stage, problemId?)` calls
`startSession` with the snapshot's `search_space_id`, `concept_id` and
`problem.difficulty`, and returns the new session id. It throws if the snapshot
has no `concept_id` or `problem`. Session views start sessions only through it.

## Invariants & gotchas
- New stage classes are `apollo-ladder*`, never a bare `stage` or `apollo-stage*`
  (the stubs reuse the session page's existing `apollo-stage-view`).
- Practice stages never show a grade, even if the payload carries one.
- `startSession` with a stage throws `stage_echo_mismatch` when the response
  echoes another stage; a missing echo reads as 4.
- Copy never says "band" or "level"
  (`scripts/dev/tests/apolloStageErrors.test.mjs`).
- A new backend stage code needs an entry in `STAGE_ERROR_CODES` and its copy.

## Related
- [browse.md](browse.md): where the picker is used.
- [tutor-chat.md](tutor-chat.md), [exam-view.md](exam-view.md): the stage views.
- [api-client.md](api-client.md): the fetchers and `ApolloErrorCode`.
- [error-surface.md](error-surface.md): renders the copy.
- Mock backend switches: `scripts/dev/mock/README.md`.
