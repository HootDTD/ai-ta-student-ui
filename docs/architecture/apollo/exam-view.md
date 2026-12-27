---
doc: apollo/exam-view
description: ApolloExamView, the Exam view for stage 5
owns:
  - components/apollo/ApolloExamView.tsx
  - app/styles/apollo-exam.css
  - app/api/apollo/sessions/[id]/exam/message/route.ts
  - lib/apollo/examApi.ts
  - lib/apollo/pickerLink.ts
related: [apollo/ladder, apollo/session-page, apollo/session-proxies, apollo/report-panel, apollo/grading-progress, apollo/composer-inputs]
last_verified: 2026-12-28
stub: false
---

# Exam view (stage 5)

The screen for the Exam, in place of `ApolloChat`.

## Interface
default `ApolloExamView(props: ApolloStageViewProps)` (see [ladder.md](ladder.md)),
keyed by `sessionId`, so its local state is per session.

`sendExamMessage(sessionId, message)` in `lib/apollo/examApi.ts` posts to the
`exam/message` proxy and resolves to `{received, message: {id, turn_index,
content}}`; a refusal is an `ApolloApiError` with the backend's code. The `id`
is the one the next snapshot gives the same row. The Exam's Done is
`finishTeaching` in `api.ts`.

## What it shows
`state.exam.state` drives it (missing = `writing`), in this order:
- **Report** (`state.report`, or the Done response): `ApolloReportPanel` with
  `label="Exam grade"` in the report layout, no POST. "Try again from scratch"
  is `startStage(5, problem.id)`, "Next problem" opens the picker through
  `pickerHref` with this concept, difficulty and stage 5, with no start call.
- **Waiting**: `ApolloGradingProgress` with `EXAM_GRADING_STAGES`, while this
  view's `POST /done` is in flight or the snapshot says `grading`.
- **Closed** (`state.closed`), or a graded attempt whose report could not be
  replayed: one sentence and "Back to problems", no composer.
- **Writing**: an instruction, the student's messages (snapshot plus those sent
  since, matched by `id`), each with the same "Received.", the shared
  `ApolloComposer` (`enterSends`; the shared `Composer` plus Sketch and Talk, see
  [composer-inputs.md](composer-inputs.md)), and "Submit for grading".

## Data flow
- A message is added and the draft cleared only after the server answered.
- Submit is off until one message is stored and while one is being sent. With
  unsent text in the box it says so and does nothing else. The same for a sketch
  or speech that is not text yet (`composerRef.unfinished()`), checked first.
- Any failed `POST /done` except `grading_in_progress` re-reads the snapshot
  once; the snapshot then decides between writing, waiting and report.
- A send refused with `session_frozen`, `session_closed` or `problem_withdrawn`
  re-reads it too. The draft stays in the box.
- While another request is grading (snapshot `grading`, or
  `grading_in_progress`), `reload()` runs every 4 seconds, one at a time.
- If a grading watched that way ends in `writing` with no report on an open
  session, the view shows "Grading didn't finish. Your answer is saved. Submit
  it again." (only the tab that posted `/done` gets the failure itself).
- The report is saved after the grade, so one without `topics` is re-read up to
  3 more times, 4 seconds apart; a snapshot report with `topics` wins over the
  Done response.
- A `graded` snapshot without a report calls `finishTeaching` once (a ref
  guards React strict mode) to replay the stored grade.
- `onProgressChanged` is called when a report appears.

Sent parts are the same student bubbles as the other levels (the section carries
`apollo-chat`). Layout classes come from `apollo-session.css` and the finish line
(`chat-dock.md`); `apollo-exam.css` adds the instruction, the receipt line and
the disabled Submit; it also sets the answer box (five lines, up to 45% of the
height; three lines on a narrow window).

## Picker link
`lib/apollo/pickerLink.ts`, pure, for any view that sends the student to the
problem picker (never write the URL by hand):
- `pickerHref({classId, conceptId, stage, difficulty})` is
  `/apollo?class=N&concept=C&stage=S&difficulty=D`. A missing stage or
  difficulty is left out; with no concept id it is `/apollo?class=N`.
- `pickerTarget(params)` reads it back as `{conceptId, stage?, difficulty?}`,
  or null without a positive whole concept id. A stage outside 1 to 5 or an
  unknown difficulty is dropped.

`concept` is the numeric `state.concept_id`, not the slug in
`state.problem.concept_id`.

## Mock backend
`routes/apollo-exam.mjs`, `fixtures/apollo-exam.mjs` and `verify/apollo-exam.mjs`
under `scripts/dev/mock/`. The Done outcome is `set?done=` (a report profile,
`fail` or `error:<code>`) and the wait is `set?grade=`. An Exam grade never
enters the Teach Apollo grade map, and no idea in its report is `unprobed`.

Manual checks (the view has no automated tests; `set?speed=1&grade=9000`):
- `set?done=fail`, submit, reload during the wait: the box returns with the
  "Grading didn't finish" line. Same for a second tab that pressed Submit.
- Same Exam in two tabs, submit in one, send in the other: it moves to the wait.
  After End in one tab, a send in the other shows the closed screen.
- A report without `topics` cannot be served by the mock: replace `report.topics`
  in the snapshot response (devtools override). The page re-reads 3 times, then
  stops.

## Invariants & gotchas
- Nothing answers what the student writes: never mount the coverage meter, the
  finish line component, celebrations, Ask Hoot, the echo guard or an Apollo reply.
- Never POST `/done` to check on a grade; only Submit and the one replay do.
- The draft lives in a `draftStore` ref because the composer is unmounted while
  waiting; a failed grade returns it.
- Call `onConversationAction` when the student acts and when the recap or
  report first shows: the narrow-screen problem closes on it. For an action it is
  the first thing the handler does; from an effect it goes through
  `queueMicrotask` ([problem-panel.md](problem-panel.md)).
- The Exam's new fetcher files AND proxy route files (`exam/message`)
  are owned here, not in `apollo/session-proxies`.
