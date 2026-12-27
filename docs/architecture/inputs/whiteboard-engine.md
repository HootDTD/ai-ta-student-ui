---
doc: inputs/whiteboard-engine
description: Whiteboard state and commands - board log, history, selection, text, view
owns:
  - lib/whiteboard/board.ts
  - lib/whiteboard/boardStore.ts
  - lib/whiteboard/geometry.ts
  - lib/whiteboard/history.ts
  - lib/whiteboard/keepInView.ts
  - lib/whiteboard/scene.ts
  - lib/whiteboard/selectionCommands.ts
  - lib/whiteboard/strokes.ts
  - lib/whiteboard/textCommands.ts
  - components/whiteboard/useBoard.ts
related: [inputs/timeline, inputs/whiteboard-tools, inputs/whiteboard-input, inputs/whiteboard-chrome]
last_verified: 2026-12-26
stub: false
---

# Whiteboard engine (`lib/whiteboard/`)

The board without React or DOM. Its document is the timeline's append-only log; what is
on the board is the fold of that log.

## Interface
- `createBoard(clock, initial)` → `BoardEngine`: `read()`, `subscribe()`, and every
  command (strokes, tools, selection, text, view, undo, redo, clear). Pointer code, keys
  and controls all go through it. `useBoard` (React) adds `canUndo`, `canRedo`, `zoom`
  and reports each new log to `onEvents`.
- `boardStore.ts` — the state, and the three settings kept per browser in
  `localStorage`: `hoot_pencil`, `hoot_keep_tool`, `hoot_character_keys` (`on`/`off`).
- `scene.ts` — a finished gesture as events. `history.ts` — undo and redo as inverse
  events. `geometry.ts` — drag, hit test, move, scale, resize. `keepInView.ts` — the view
  when a panel takes part of the paper, a shape must be shown, or a text was written past the edge.

## Data flow
`strokes.ts` holds the gesture in progress, a value replaced on each move. Listeners are
told, so the canvas repaints; the log changes only when the gesture ends. `settle()`
finishes whatever is open (stroke, nudge, text) before the board closes.

## Invariants & gotchas
- **History is read from the log, not kept beside it.** Reopening or reloading gives back
  undo and redo with nothing else stored.
- **Events that share a time are one gesture**, so one undo step. All changes of a gesture
  go through one `commit`, which gives it a time later than the one before.
- Undo puts back an earlier version of a shape with its earlier `t1`; a real edit always
  gets a new `t1`, so the two cannot be confused.
- Shapes carried from an earlier turn cannot be undone, only erased. A copy is new work
  and is never marked carried.
- A shape that leaves the board leaves the selection, or undoing an erase could bring back
  an old selection and the next move would take shapes the student did not pick.
- A held arrow key is previewed as `nudge` and logged once, on release.
- Shapes are hit on their line, not inside: erasing a word in a box must not erase the box.
- Resizing stops at 8 units and never mirrors; a selection that holds text keeps its
  proportions.
- `resize(paper, "corner" | "center")` and `reveal(id)` serve a panel beside the paper
  (Live). A resized window or a rotation keeps the centre (W-29).
- Shape ids use `crypto.getRandomValues`; `randomUUID` needs a secure context.
