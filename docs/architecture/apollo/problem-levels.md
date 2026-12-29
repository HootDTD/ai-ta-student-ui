---
doc: apollo/problem-levels
description: The problem list of a course with stages, any problem at any level, and the pure rules behind it
owns:
  - lib/apollo/problemLevels.ts
  - components/apollo/ApolloProblemLevels.tsx
  - app/styles/apollo-levels.css
related: [apollo/browse, apollo/ladder, apollo/api-client, shared-ui/math-markdown, shared-ui/ui-primitives]
last_verified: 2026-12-29
stub: false
---

# Problems and levels

The concept's problems on a course with stages. Students see "level", never
"stage"; the code says stage. [browse.md](browse.md) mounts it.

## Interface

**`problemLevels.ts`** (pure; tests beside it):
- `pickLevel(picker, chosen?, linked?)`: where the slider stands. The
  student's own choice, else the level a link asked for, else
  `recommended.stage`, else the lowest served; never a level not `available`.
- `problemRows(problems, picker, {conceptId, level})`: per row `problem`,
  `open`, `progress`, `attempts[] {stage, label, band, view}`, `primary {label,
  stage, resumes}`, `note`, `levels[] {stage, state, action}` and `missing`.
- `emptyNotice(picker, difficulty)`: `{reason, difficulties}` for an empty list.
- `openElsewhere(rows, picker, {concepts, conceptId, difficulty})`:
  `{sessionId, label, where}` or null.

**`ApolloProblemLevels({rows, classId, resumeId?, busy, onStart(problemId,
stage), onContinue(sessionId)})`**. It also exports `PREVIEW_CHARS`,
`MoreButton` and `FeedbackPanel`, which the list without stages uses.

## Rules
- **The slider sets the level, the list never changes for it.** `level` is
  where the slider stands ([ladder.md](ladder.md)); it decides only what each
  row's main button starts. No level hides a problem or its history.
- **Opening a row:** "All levels" / "Hide levels", quiet text with a chevron
  that turns (`.apollo-levels__toggle`; never underlined). It shows the level
  lines and the whole statement.
- **Long statements:** one longer than `PREVIEW_CHARS` is cut to two lines and
  gets "Show full problem" / "Show less" (the same quiet toggle) under it, which
  opens the text without opening the levels. An open row shows it whole.
- **Listed:** every problem an `available` level offers, in backend order,
  whatever was done; the open one first, even if nothing offers it.
- **Open** means `picker.resume` matches the problem and this concept.
  `started` alone means attempted.
- **Status line:** "In progress: {level}" on the open problem, then "Already
  attempted:" and one chip per other level in `done` or `started`, or "Not
  started". A graded level's chip says "{level} · graded {word}" with the grade
  colour (`data-grade`); the word "graded" keeps "Advanced" from reading as a
  difficulty. Grades only at levels 4 and 5; never a letter or score. The open
  problem keeps its earlier attempts.
- **Looking back is on the chip, one click:** `picker.sessions[code][level]`
  makes the chip a link to that session (its `aria-label` adds "View what you
  did" at 1 to 3, "View feedback" at 4 and 5). Without one, Teach Apollo and Exam feedback from
  `grades` opens under the row's head (`FeedbackPanel`), toggled by the chip.
  Otherwise the chip is plain text. The backend sends no session for level 4,
  which does not reopen as its report.
- **Main button:** "Continue {level}" for the open problem, wherever the slider
  stands. Otherwise the slider's level: "Start {level}", or "{level} again" if
  finished there. A problem that lacks that level takes the next harder level
  it has, else the hardest easier one, and `note` says "No {level} for this
  problem yet."
- **Level lines:** each available level that offers the problem, plus the open
  one, with its description (hidden under 680px), state ("In progress",
  "Already attempted", with "· graded {word}") and "Continue", "Do again" or
  "Start". Under them `missing` names the served levels the problem has no
  script for ("… aren't written for this problem yet.").
- **Empty:** the first reason that is not `all_practiced`, else "No
  {difficulty} problems…", with a "See {difficulty} problems" link per
  `other_difficulties` of any level.
- **Open elsewhere:** an open session whose row is not listed gets one quiet
  line naming the other difficulty or concept, with "Continue {level}".

## Invariants & gotchas
- One row is open at a time. Its state is local, so it resets when the list
  remounts (concept, difficulty, reload). The slider's level is not: see
  [browse.md](browse.md).
- With any session open, a start asks first (`ConfirmInline`) beside the button
  pressed. "Continue" makes no request.
- Repeated buttons are told apart by `aria-describedby` the statement, and
  inside a row by an sr-only level name.
- Every start is framed (`.apollo-levels__do`), on a row and on a level line.
  The one solid button on the list is "Continue" on the open problem.
- The row's lists are named for tests and screen readers: "Already attempted"
  (the chips) and "Levels" (the lines).

## Related
- [ladder.md](ladder.md): stage names and wire types.
