---
doc: inputs/whiteboard-render
description: How the whiteboard is painted and turned into pictures
owns:
  - lib/whiteboard/export.ts
  - lib/whiteboard/palette.ts
  - lib/whiteboard/render.ts
  - lib/whiteboard/selectionFrame.ts
  - lib/whiteboard/stroke.ts
  - components/whiteboard/useBoardSide.ts
  - components/whiteboard/useCanvas.ts
  - components/whiteboard/useFinish.ts
related: [inputs/contract, inputs/timeline, inputs/whiteboard-engine, shell/layout-and-design-system, shell/theme-and-motion]
last_verified: 2026-12-26
stub: false
---

# Whiteboard rendering

## Interface
- `palette.ts` — every ink on three papers (`PaletteSide`): the board in the `light` and
  `dark` theme, and the `model` picture with fixed light values. `useBoardSide` is the theme.
- `render.ts` — `drawBoard`, `drawShape`, `measureText`. `stroke.ts` — pen outlines
  (`perfect-freehand`) as cached paths. `selectionFrame.ts` — frame and handles,
  and `frameOnScreen`, where the bar goes.
- `useCanvas` — the scene canvas (finished shapes) and the live canvas (stroke, selection),
  painted once per frame, plus wheel, pinch and zoom keys.
- `export.ts` — `renderSketch(events, side)`: the log as a `Sketch`, null when nothing is on
  the board; throws when the browser cannot make a picture. `renderReduced(events)`: one
  light picture of at most 768 px, for Live. `useFinish` is Done.

## Pictures
| Picture | Paper | Size | Use |
|---|---|---|---|
| `model` | white | long edge ≤ 1,536 px, ≤ 1 MB | sent to Hoot |
| `display` | the board's theme | the model's crop and size | the sent card |
| `thumbnail` | the board's theme | 94x50 px at the screen's density | the composer's tile |

## Invariants & gotchas
- The board's papers repeat `--bg-panel`, because a canvas cannot read a CSS variable. A
  test keeps them equal, and holds every ink to 4.5:1 on every paper.
- The crop comes from `renderCrop`, which the ink boxes sent to Hoot also use.
- A model picture over 1 MB is redrawn at three quarters of its size, not resampled.
- `sketch.side` says which theme `display` and `thumbnail` were painted for.
- The thumbnail is a render of its own with strokes of at least 1.5 px. Shrinking the
  display picture that far would make them disappear.
- Done encodes with `toDataURL` in one go. `toBlob` waits for an idle page, and keys pressed
  meanwhile went to the board instead of the text field.
- The scene is painted from the engine, not from React, so a finished stroke moves from the
  live canvas to the scene in one frame.
- Pressure is used for a pen only: fingers can report 0 and mice a constant. Outlines are
  computed with `last: true`, or the line would jump forward on release. A contact that does
  not move is a circle.
- Paths are cached by shape object; shapes are never changed in place.
- Text is drawn in the system font at one line height, and measured with the same.
