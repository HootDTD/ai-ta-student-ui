---
doc: shared-ui/special-chars-palette
description: SpecialCharsPalette math-character key grid used inside the shared composer
owns:
  - components/SpecialCharsPalette.tsx
related: [shared-ui/chat-kit]
last_verified: 2026-12-06
stub: false
---

# SpecialCharsPalette

Math-character keypad. It no longer has its own toggle: the shared
`chat/Composer` folds it open and closed ("Symbols" toggle) and makes it
`inert` while folded.

## Interface
- default `SpecialCharsPalette({ onInsert: (ch: string) => void })` →
  `.char-palette > .char-palette__grid[role=group]` with one
  `.char-palette__row` per group (Greek, Powers, Operators, Relations,
  Brackets): a `.t-label` group name then `.char-palette__key` buttons
  (`aria-label="Insert {ch}"`).

## Invariants & gotchas
- Keys use `onMouseDown` + `preventDefault()` so the textarea keeps focus;
  the composer inserts the character at the caret.
- Styling lives in `app/styles/composer.css` (no standalone palette CSS).

## Related
`shared-ui/chat-kit` (sole consumer: `Composer`).
