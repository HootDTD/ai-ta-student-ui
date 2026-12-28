---
doc: apollo/problem-levels
description: The problem list of a course with stages, any problem at any level, and the pure rules behind it
owns:
  - lib/apollo/problemLevels.ts
  - components/apollo/ApolloProblemLevels.tsx
  - app/styles/apollo-levels.css
related: [apollo/browse, apollo/ladder, apollo/api-client, shared-ui/math-markdown, shared-ui/ui-primitives]
last_verified: 2026-12-28
stub: false
---

# Problems and levels

The concept's problems on a course with stages. Students see "level", never
"stage"; the code says stage. [browse.md](browse.md) mounts it.

## Interface

**`problemLevels.ts`** (pure; tests beside it):
- `problemRows(problems, picker, {conceptId, linked?})`: per row `problem`,
  `open`, `status`, `primary {label, stage, resumes}` and `levels[] {stage,
  state, action, view}`.
- `emptyNotice(picker, difficulty)`: `{reason, difficulties}` for an empty list.
- `openElsewhere(rows, picker, {concepts, conceptId, difficulty})`:
  `{sessionId, label, where}` or null.

**`ApolloProblemLevels({rows, classId, resumeId?, busy, onStart(problemId,
stage), onContinue(sessionId)})`**. It also exports `PREVIEW_CHARS`,
`MoreButton` and `FeedbackPanel`, which the list without stages uses.

## Rules
- **One control opens a row:** "All levels" / "Hide levels", quiet text with a
  chevron that turns (`.apollo-levels__toggle`; never underlined). It shows the
  level lines and the whole statement: a statement longer than `PREVIEW_CHARS`
  is cut to two lines only while the row is closed. A row has no separate
  statement expander.
- **Listed:** every problem an `available` level offers, in backend order,
  whatever was done; the open one first, even if nothing offers it.
- **Open** means `picker.resume` matches the problem and this concept.
  `started` alone means attempted.
- **Status:** "In progress: {level}", "Already attempted: " and every level in
  `done` or `started`, or "Not started". Grade words only at levels 4 and 5;
  never a letter or score.
- **Main button:** "Continue" for the open problem. With a finished level, the
  lowest offered level above it ("Start"), else the highest offered ("again" if
  finished). Otherwise the recommendation, or the lowest offered level; an
  untouched problem prefers `linked`.
- **Level lines:** each available level that offers the problem, plus the open
  one, with its description, state ("In progress", "Already attempted",
  "Suggested next") and "Continue", "Do again" or "Start".
- **Looking back:** `picker.sessions[code][level]` links to that session ("View
  what you did" at 1 to 3, "View feedback" at 4 and 5). Without one, Teach
  Apollo and Exam feedback from `grades` opens under the line. The backend sends
  no session for level 4, which does not reopen as its report.
- **Empty:** the first reason that is not `all_practiced`, else "No
  {difficulty} problems…", with a "See {difficulty} problems" link per
  `other_difficulties` of any level.
- **Open elsewhere:** an open session whose row is not listed gets one quiet
  line naming the other difficulty or concept, with "Continue {level}".

## Invariants & gotchas
- One row is open at a time. All its state is local, so it resets when the list
  remounts (concept, difficulty, reload).
- With any session open, a start asks first (`ConfirmInline`) beside the button
  pressed. "Continue" makes no request.
- Repeated buttons are told apart by `aria-describedby` the statement, and
  inside a row by an sr-only level name.
- Level buttons are framed, never solid: the row's one solid button is the
  suggestion.

## Related
- [ladder.md](ladder.md): stage names and wire types.
