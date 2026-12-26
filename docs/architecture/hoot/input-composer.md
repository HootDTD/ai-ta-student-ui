---
doc: hoot/input-composer
description: The chat home composer - shared Composer plus the whiteboard, its tile and the sent sketch
owns:
  - components/hoot/HootComposer.tsx
  - components/hoot/SentWork.tsx
  - components/hoot/SketchButton.tsx
  - components/hoot/SketchNotices.tsx
  - components/hoot/SketchTile.tsx
  - components/hoot/loadBoard.ts
  - components/hoot/useSketch.ts
  - components/hoot/useSketchPicture.ts
related: [hoot/chat-home-page, inputs/draft, inputs/whiteboard-chrome, shared-ui/chat-kit]
last_verified: 2026-12-26
stub: false
---

# Hoot composer (`components/hoot/HootComposer.tsx`)

## Interface
**`HootComposer({ composerRef, work, ...ComposerProps })`** — renders the shared `Composer`
with **Sketch** in `extraActions`, the tile in `trayLead`, `sendable` while a sketch is
attached and `work.text` as `draftStore`; above it the notices, beside it the board.

**`SentWork({ sketch })`** — the sketch in the student's turn, at most 288 px high.

## Data flow
1. Sketch, or the tile, loads the board chunk (`loadBoard`) and opens `Board` on the draft's log.
2. Every gesture goes to the draft. **Done** attaches the finished `Sketch` and never sends.
   **Cancel**, and Back, keep the log: the tile then says "Draft, not attached" with Attach and
   Delete, or "Edits not attached" when an earlier Done stands.
3. Removing offers Undo for 6 s.
4. `useSketchPicture` draws the tile of a log that has no picture: cancelled, or back after a
   reload. `useThemedSketch` redraws an attached one when the theme changes.

5. Send takes the attached sketch with the text and photos (`send` in
   [chat-home-page.md](chat-home-page.md)); a turn Hoot never began to answer comes back here.

## Invariants & gotchas
- The board is loaded with a plain `import()`. `next/dynamic` would throw a failed load during
  render and take the page down; here it is a notice with "Try again".
- After Done and Remove, focus goes to the text field with a fine pointer and to the sketch's own
  controls otherwise: in the text field a finger would raise the on-screen keyboard.
- Cancel focuses the control that opened the board; Safari does not focus a pressed button.
- Each opening has its own key, or a board opened while the last one fades would be the old one.
- The button is named "Sketch: open whiteboard": speech control finds it by the word it shows.
