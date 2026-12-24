---
doc: apollo/ladder
description: Apollo stages, their wire types, stage error copy, the stage picker and starting a stage session
owns:
  - lib/apollo/stages.ts
  - lib/apollo/stageErrors.ts
  - lib/apollo/stageStart.ts
  - components/apollo/ApolloLadderPicker.tsx
  - app/styles/apollo-ladder.css
  - app/styles/apollo-tutor.css
  - app/styles/apollo-recap.css
  - app/styles/apollo-exam.css
related: [apollo/api-client, apollo/browse, apollo/error-surface]
last_verified: 2026-12-24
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
  (`closed`), `PracticeView` (`practice`), `StageRecap` (`recap`),
  `ExamSnapshot` (`exam`), `ExamReport` (`report`).
- `sessionStage(state)`: `state.stage`, else 4.
- `visibleProblems(problems, picker, stage)`: the codes in `offered[stage]`, in
  backend order.
- `stageMark(picker, stage, code)`: `grade` (stages 4 and 5 only), else
  `finished`, else `tried`, else `null`.
- `initialStage(picker, selected?)`: `selected` while the course still serves
  it, else the recommended stage.

**`ApolloLadderPicker({picker, stage, onChange, disabled?})`**: a fieldset of
native radios, one per `picker.available`, with name, one-line description,
"Recommended" and "Finished" marks, and `recommended.reason` under the group.
`recommended.harder` is advice carried by that reason; nothing changes the
difficulty. [browse.md](browse.md) holds the selection and the list rules.

`apollo-ladder.css` holds the picker, the "Continue" row and the empty stage.
`apollo-tutor.css`, `apollo-recap.css` and `apollo-exam.css` are empty owned
slots for the practice and Exam views, already imported by `globals.css`.

**`stageErrors.ts`** (no imports): `STAGE_ERROR_CODES` (the backend's stage
`error_code` strings), `StageErrorCode` (those plus the client-only
`stage_echo_mismatch`), `isStageErrorCode`, `stageErrorTitle(code)`,
`stageErrorDetail(code, extra)`. Every code has its own copy. Only
`tutor_unavailable` reads `extra`: `student_message` null means nothing was
saved.

**`stageStart.ts`**: `startStageFromSnapshot(state, stage, problemId?)` calls
`startSession` with the snapshot's `search_space_id`, `concept_id` and
`problem.difficulty`, and returns the new session id. It throws if the snapshot
has no `concept_id` or `problem`. Session views start sessions only through it.

## Invariants & gotchas
- No class is named `stage` or `apollo-stage*`.
- Practice stages never show a grade, even if the payload carries one.
- `startSession` with a stage throws `stage_echo_mismatch` when the response
  echoes another stage; a missing echo reads as 4.
- Copy never says "band" or "level"
  (`scripts/dev/tests/apolloStageErrors.test.mjs`).
- A new backend stage code needs an entry in `STAGE_ERROR_CODES` and its copy.

## Related
- [browse.md](browse.md): where the picker is used.
- [api-client.md](api-client.md): the fetchers and `ApolloErrorCode`.
- [error-surface.md](error-surface.md): renders the copy.
- Mock backend switches: `scripts/dev/mock/README.md`.
