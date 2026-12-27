---
doc: inputs/timeline
description: Turn clock, append-only board log and its reduction to the wire
owns:
  - lib/inputs/timeline/bounds.ts
  - lib/inputs/timeline/clock.ts
  - lib/inputs/timeline/continueSketch.ts
  - lib/inputs/timeline/index.ts
  - lib/inputs/timeline/log.ts
  - lib/inputs/timeline/mergeSpeech.ts
  - lib/inputs/timeline/toWork.ts
related: [inputs/contract]
last_verified: 2026-12-27
stub: false
---

# Timeline (`lib/inputs/timeline/`)

Puts drawing and speech on one clock and reduces them to the `work` of a turn. Pure.

## Interface
- `startClock(elapsed)`, `clockTime(clock, pageTime)`, `now(clock)`,
  `lastTime(events, segments)` — a turn's clock; `lastTime` is where it resumes
  after a reload.
- `append(events, event)`, `visibleShapes(events)` — the log and its fold.
- `continueSketch(events)` — first log of a turn that goes on from a sent sketch.
- `shapeBounds`, `boundsOf`, `renderCrop`, `Box` — geometry in board units.
- `toWork(events, segments, modelRender)` — the `work` as it is sent, or null with too many
  shapes to send, which the student must be told.

## Data flow
The first of board or microphone to open starts the clock at 0. Every board gesture
appends one event. At Send, `toWork` takes the log as it stood at the last Done, the
phrases with their current text, and the model render.

## Invariants & gotchas
- `append` never changes the log it is given, so the log kept at Done is stable.
- Times never go below 0 (the audio start is an estimate) and are sent as at most one
  hour, so a board left open cannot make a turn impossible to send.
- The board export must use `renderCrop`: ink boxes are normalised to that crop, and a
  second definition would point them at the wrong place.
- A shape undone within a second is a mis-stroke and is dropped; an erased one is sent
  with `removed_at`, because what a student rejected is part of the explanation.
- Ink is sent only with a render; the server refuses boxes without a picture.
- Past 500 phrases, those with the shortest pause before them are joined.
- Carried shapes lose every time, points included: the old ones belong to another clock.
- A log that changes a shape it never added is a defect and throws.
