---
doc: inputs/whiteboard-input
description: Pen, touch, mouse, wheel and key handling on the whiteboard
owns:
  - lib/whiteboard/nearness.ts
  - lib/whiteboard/pointerPolicy.ts
  - lib/whiteboard/pointerReadings.ts
  - components/whiteboard/focusCanvas.ts
  - components/whiteboard/hasOpenPopover.ts
  - components/whiteboard/shortcutKeys.ts
  - components/whiteboard/useFloating.ts
  - components/whiteboard/usePointerInput.ts
  - components/whiteboard/useShortcuts.ts
  - components/whiteboard/useToolbarKeys.ts
related: [inputs/whiteboard-engine, inputs/whiteboard-tools, inputs/whiteboard-chrome]
last_verified: 2026-12-27
stub: false
---

# Whiteboard input

## Interface
- `pointerPolicy.ts` — `decide(state, step, device)`: pure; whether a contact draws,
  erases, pans, zooms or is a palm. `usePointerInput` feeds it DOM events and runs its
  commands on the engine.
- `pointerReadings.ts` — coalesced samples to record, at most two predicted ones to draw.
- `useFloating` + `nearness.ts` — a control over the paper yields to a stroke.
- `useShortcuts` (keys of the whole dialog), `useToolbarKeys` (arrows inside the strip),
  `focusCanvas`, `shortcutKeys` (names of the modifier keys on this platform).

## Pointer rules
- **The first pen contact turns on pencil mode, once per browser** (needs a touch screen).
  From then on one finger never draws, since it is usually a palm, and touch ink that is
  unfinished or ended under 500 ms ago is removed: the palm lands first. "Use finger too"
  or More turns it off for good.
- A second finger within 500 ms makes the first mark a pinch; an older stroke is kept.
- `pointercancel` keeps a pen stroke and drops a touch stroke: it is how a platform reports
  a palm.
- Without coalesced events (Safari before 18.2, insecure origins), or when the list belongs
  to another pointer, the event itself is the sample. Predicted points are never stored.
- A press on the paper that closes a popover (Voice options) draws nothing.
- The release adds no point: a lifted pen reports no pressure and would thin the end.
- Touch is also blocked with non-passive listeners (`useCanvas`), because `touch-action`
  alone does not stop Pencil gestures in Safari.

## Controls and strokes
- During a stroke no floating control takes input; one dims to 40% within 32 px of the
  stroke and comes back 600 ms after it. It marks its own element, so no React render.
- For 300 ms after a pen stroke, touch on controls is cancelled at `touchstart` and
  `touchend`; the pen and the mouse still work.

## Keys and focus
- Keys work anywhere in the dialog except in the text field, and not under a dialog above
  the board. While a popover is open only Ctrl/Cmd shortcuts run. Single letters can be
  turned off (WCAG 2.1.4).
- Escape steps back (text, selection, kept tool, Select) and never closes the board.
- A press by pointer gives focus back to the canvas, one by keyboard does not: the click's
  `detail` tells them apart. Otherwise Space, held to pan, would press the last button.
- The strip handles arrows in a native listener. React listens on the document like the
  board's own keys, so stopping a React event would come too late.
- The canvas shows a focus ring only when focus came from the keyboard; `data-ringless`
  keeps how it arrived, because browsers turn `:focus-visible` on at any key press.
