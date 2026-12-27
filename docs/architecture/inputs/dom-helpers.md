---
doc: inputs/dom-helpers
description: Small DOM helpers of the inputs - Back entry, popover placement and keys, object and data URLs
owns:
  - lib/inputs/dom/dataUrl.ts
  - lib/inputs/dom/hasFinePointer.ts
  - lib/inputs/dom/moveFocus.ts
  - lib/inputs/dom/popoverPlacement.ts
  - lib/inputs/dom/sheetHistory.ts
  - lib/inputs/dom/swallowPress.ts
  - lib/inputs/dom/useLatest.ts
  - lib/inputs/dom/useObjectUrl.ts
related: [inputs/whiteboard-chrome, hoot/input-composer]
last_verified: 2026-12-26
stub: false
---

# DOM helpers (`lib/inputs/dom/`)

Only what the design system has no equivalent for.

## Interface
- `holdSheetEntry(onBack)` — one history entry for an open modal, so Back closes it. Returns
  the release.
- `placePopover(anchor, panel, viewport, align)` — below the anchor, above when there is no
  room, 8 px inside the screen.
- `moveFocus(panel, event)` — arrow keys walk a panel's buttons.
- `swallowPress(press)` — keeps a press, and any finger that joins it, from reaching anything
  up to its click.
- `toDataUrl(blob)`, `hasFinePointer()`, `useLatest(value)` (a ref for effects), `useObjectUrl(blob)` (revoked
  on unmount; null until there is a blob).

## Invariants & gotchas
- Entries are numbered by depth, so Back closes only the top modal. The release waits one
  microtask and a modal that opens meanwhile takes the entry over: React strict mode remounts
  effects at once.
- The entry adds `sheetDepth` to the router's own history state and never a URL.
- The page's own entry is set to manual scroll restoration, or closing a modal would put the
  page back where it was when the modal opened.
