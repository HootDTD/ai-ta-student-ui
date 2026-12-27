---
doc: inputs/whiteboard-chrome
description: The whiteboard modal and the controls around its paper, plus whiteboard.css
owns:
  - components/whiteboard/Board.tsx
  - components/whiteboard/BoardButton.tsx
  - components/whiteboard/BoardCanvas.tsx
  - components/whiteboard/BoardConsent.tsx
  - components/whiteboard/BoardDialog.tsx
  - components/whiteboard/BoardFloating.tsx
  - components/whiteboard/BoardMoreMenu.tsx
  - components/whiteboard/BoardOutline.tsx
  - components/whiteboard/BoardPencilChip.tsx
  - components/whiteboard/BoardPopoverButton.tsx
  - components/whiteboard/BoardSelectionBar.tsx
  - components/whiteboard/BoardShortcuts.tsx
  - components/whiteboard/BoardStylePopover.tsx
  - components/whiteboard/BoardSwitch.tsx
  - components/whiteboard/BoardTextEditor.tsx
  - components/whiteboard/BoardToolButton.tsx
  - components/whiteboard/BoardToolStrip.tsx
  - components/whiteboard/BoardTopBar.tsx
  - components/whiteboard/BoardUndoRedo.tsx
  - components/whiteboard/BoardZoomChip.tsx
  - components/whiteboard/useModalDialog.ts
  - components/whiteboard/useNarrow.ts
  - components/whiteboard/usePopover.ts
  - components/whiteboard/useReturnFocus.ts
  - components/whiteboard/useTextField.ts
  - components/whiteboard/index.ts
  - lib/whiteboard/barPlacement.ts
  - app/styles/whiteboard.css
related: [inputs/whiteboard-engine, inputs/whiteboard-input, inputs/whiteboard-render, inputs/live, inputs/dom-helpers, hoot/input-composer, shared-ui/ui-primitives]
last_verified: 2026-12-27
stub: false
---

# Whiteboard chrome (`components/whiteboard/`)

## Interface
- `index.ts` — `Board`, `renderSketch`, `renderReduced`: one chunk, loaded in the browser on
  first use ([input-composer.md](../hoot/input-composer.md)).
- **`Board({ clock, initial, attached, speech?, live?, onEvents, onDone, onCancel })`** — mount it inside
  `AnimatePresence`. `initial` and `clock` are read once. `onCancel` also covers Back and any
  close the platform makes; a stroke in progress is reported to `onEvents` first. `live` (`BoardLive`) is Hoot's chip and card, the shape to outline, and a
  callback that tells whether the student is drawing or writing.

## Parts
- `BoardDialog` (`onScrimPress?`: a press outside; the sent sketch's viewer uses it) + `useModalDialog` — native modal `<dialog>`: the whole viewport, or a window
  inset 24 px at ≥1024 px with a fine pointer; `layout="card"` for the shortcuts and the voice notice.
  `BoardConsent` is that card with a text and two answers, before the first use of speech or Live.
  `ui/Sheet` does not fit: it becomes an in-layout rail at 1200 px and closes on Escape.
- `BoardTopBar` — Cancel, Hoot's chip, More, Done ("Update" with a sketch attached).
- `.board__companion` — Hoot's card: 36% of the width (at least 360 px) right of the paper from 1024 px,
  above it below that. Under 560 px it also holds the chip, for which the top bar has no room.
- `BoardOutline` — a dashed frame 8 px outside the shape Hoot means. The view first moves to show it.
- `BoardToolStrip` — one `role="toolbar"` tab stop. Below 560 px (`useNarrow`) the four
  shapes share one button and Undo and Redo move to the top bar.
- `BoardToolButton`, `BoardStylePopover`, `BoardMoreMenu` on `BoardPopoverButton` — popovers
  that stay open for several choices and hold switches, which `ui/Menu` cannot. The press that
  closes one reaches nothing else, so it leaves no ink.
- `BoardSelectionBar` — Move, Larger, Smaller, Duplicate, Delete; placed by `barPlacement`,
  and not shown while the selection is off the paper.
- `BoardTextEditor` + `useTextField` — a real text field over the canvas (Scribble, input
  methods). `BoardShortcuts`, `BoardPencilChip`, `BoardZoomChip` (fine pointers only).

## Look
Flat paper and ink on the design system's tokens. The paper is `--bg-panel`; panels over it
are outlined in ink, not bordered, so their insides keep whole pixels. The chosen tool is a
solid ink block. Popovers and menu rows use `.popover` and `.menu__item`. Fades and a 4 to
6 px rise only, on `DUR` and `EASE`.

## Invariants & gotchas
- Hoot's card is beside the paper and never over it, so it cannot cover ink. The paper then changes its
  size and the engine keeps the drawing in place, or fits it when a part would be covered.
- Targets are 44 px, 48 on a coarse pointer; the face inside is smaller. Test: `whiteboard-access`.
- Board buttons use `aria-disabled`, never `disabled`: Undo loses its use while it has focus.
- A disabled icon is faint, not its face, which carries the focus ring.
- Hover styles sit under `(hover: hover)`, because a finger's hover sticks after the tap.
- The hint on an empty board is hidden while the transcript over it is open.
- `.board__clear` is the empty space between the floating controls. Its band is where the
  view fits a drawing and where the selection bar may go.
- With a finger `speech` (Talk and the voice bar) and then the notices sit under the top bar, away from the
  palm, so a notice moves no control; with a mouse the notices, then `speech` 8 px above the strip.
- A text that ran past the edge while it was written stays in view (`revealWritten`); otherwise
  the pan made for writing is undone.
- A panel of the strip has an edge of paper: both it and Talk end 8 px above the strip, and Talk's outline, which
  is outside its box, would show below the panel.
- Under 480 px of height the sketch tile is one 44 px row, with Edit beside the picture.
- Under a sketch tile the gap belongs to the tray: the text field's own padding scrolls away.
- `.board` is `overflow: clip`. Browsers scroll a hidden overflow to follow a caret and would
  carry the controls away.
- The text field is never under 16 px, because iOS zooms the page into smaller ones.
- Larger and Smaller leave the selection bar where it is, so they can be pressed again.
