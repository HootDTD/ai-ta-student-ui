---
doc: inputs/whiteboard-tools
description: What each whiteboard tool does with a contact
owns:
  - lib/whiteboard/tools/drag.ts
  - lib/whiteboard/tools/eraser.ts
  - lib/whiteboard/tools/hand.ts
  - lib/whiteboard/tools/pen.ts
  - lib/whiteboard/tools/select.ts
  - lib/whiteboard/tools/shape.ts
  - lib/whiteboard/tools/text.ts
  - lib/whiteboard/tools/tool.ts
related: [inputs/whiteboard-engine, inputs/whiteboard-input]
last_verified: 2026-12-26
stub: false
---

# Whiteboard tools (`lib/whiteboard/tools/`)

A `Tool` turns a contact into a `Gesture`: `move(samples)` returns the next gesture,
`preview(predicted)` says what to draw meanwhile, `end(t)` the `Outcome` (add, update,
erase, select, tap, edit, none). No tool touches the log; `strokes.ts` applies outcomes.

## Interface
- `pen`, `eraser`, `shapeTool(kind)`, `text`, `select`, `place` (a selection moved by a
  tap), `hand`. `PLACING_TOOLS` are the ones "Keep tool after drawing" locks.
- `hand.ts` also has the view maths: `toBoard`, `toScreen`, `lookFrom`, `fitView`,
  `nextZoom` (25% to 400%), and `Paper`, the canvas size plus the band its controls leave free.
- `select.ts` also has `selectedShapes`, `selectionFrame`, `framedShapes`, `cursorAt` and
  `shownStyle` (null for a property the selection does not share).

## Invariants & gotchas
- A press becomes a drag after 4 px, 6 for a finger (`isDrag`). Below that a shape tool
  places a default shape, 160x100 on screen, and Select selects. With Move in the
  selection bar and Enter to place in the middle, nothing needs dragging (WCAG 2.5.7).
- Shift constrains to a square, a circle or 15 degree steps, and extends a selection.
- A preview may redraw existing shapes: the canvas hides their originals, so moving a shape
  needs nothing more.
- A shape drawn with a mouse returns to Select, because it is usually adjusted next; one
  drawn with a pen or a finger does not. A finished text always returns, unless the tool is
  kept: the tap that finishes it would otherwise open another field.
- A second tap opens a text only within 500 ms, or a later tap on a selected text would
  raise the on-screen keyboard unasked.
- Points are kept to 0.01 units so that the stored draft stays small.
- `fitView` never enlarges past 100% and leaves 24 px.
