---
doc: hoot/input-composer
description: The chat home composer - shared Composer plus the whiteboard, its tile, dictation and Live
owns:
  - components/hoot/HootComposer.tsx
  - components/hoot/SketchButton.tsx
  - components/hoot/SketchNotices.tsx
  - components/hoot/SketchTile.tsx
  - components/hoot/loadBoard.ts
  - components/hoot/useSketch.ts
  - components/hoot/useSketchPicture.ts
  - components/hoot/useSpeech.ts
related: [hoot/chat-home-page, hoot/work-turn, inputs/draft, inputs/whiteboard-chrome, inputs/voice-ui, inputs/live, shared-ui/chat-kit]
last_verified: 2026-12-28
stub: false
---

# Hoot composer (`components/hoot/HootComposer.tsx`)

## Interface
**`HootComposer({ composerRef, sketchRef, speechRef, work, courseId, speechAvailable, onSend, ...ComposerProps })`**
— renders the shared `Composer` with **Sketch** and **Talk** in `extraActions`, Hoot's row, the voice bar and
caption in `header`, the tile in `trayLead`, `sendable` while a sketch is attached or words are on
their way, and `work.text` as `draftStore`; above it the notices, beside it the board and the voice
and Live notices. `onSend` takes no text: the page reads `work`, which has the last spoken words by then.

**`SketchHandle`** (`sketchRef`) — `open(opener)` opens the board for the empty state and Continue
sketch; `focusDraft()` moves focus to a draft the page has put into the composer; `focusComposer()` brings it
back without raising the on-screen keyboard.

**`SpeechHandle`** (`speechRef`) — `talk()` for the empty state; `finish()` stops recording and waits for
the last words, false when some are missing.

## Data flow
1. Sketch, or the tile, loads the board chunk (`loadBoard`) and opens `Board` on the draft's log.
2. Every gesture goes to the draft. **Done** attaches the finished `Sketch` and never sends.
   **Cancel**, and Back, keep the log: the tile then says "Draft, not attached" with Attach and
   Delete, or "Edits not attached" when an earlier Done stands.
3. Removing offers Undo for 6 s.
4. `useSketchPicture` draws the tile of a log that has no picture: cancelled, or back after a
   reload. `useThemedSketch` redraws an attached one when the theme changes.
5. Send clears the whole draft, a drawing that was not attached included (C-10). A turn that comes
   back brings its reason (`work.returned`), shown here with Send again until its sketch changes.
6. `useSpeech` puts each final phrase into the draft and shows it with `Composer.replace`, which keeps
   the caret and the end of the text in view. One session serves the composer and the board.
7. Send while listening stops the microphone and waits up to 4 s. Words still missing hold the turn
   back: "The last few words may be missing." with Send and Edit.
8. When the chat view is left the composer is unmounted: the microphone stops, the draft is flushed, and
   words still on their way reach it for up to 4 s, unless it is sent, replaced or signed out first.
9. `useLive` follows the same draft. Its row stands in `header` while a voice session is open, while Hoot
   follows, and after a failure, and gives way to the board's own card while the board is open.

## Invariants & gotchas
- Hoot's row is above the voice bar, because the caption belongs right above the text it ends up in. In a low
  window they stand side by side ([voice-ui.md](../inputs/voice-ui.md)).
- When that row leaves with the focus in it, focus goes back to the composer.
- Input-method, undo and key events are caught on a wrapper around `Composer`, so Apollo's composers
  know nothing of dictation.
- Talk needs a course, because the token is checked against its membership.
- While Hoot answers, Send with the microphone on does nothing: it would only cut the recording off.
- The board is loaded with a plain `import()`. `next/dynamic` would throw a failed load during
  render and take the page down; here it is a notice with "Try again".
- After Done and Remove, focus goes to the text field with a fine pointer and to the sketch's own
  controls otherwise: in the text field a finger would raise the on-screen keyboard.
- Continue sketch opens the board on carried shapes. Cancelled with nothing drawn, they are removed
  again; otherwise looking at an old sketch would leave a draft.
- Cancel focuses the control that opened the board; Safari does not focus a pressed button.
- Each opening has its own key, or a board opened while the last one fades would be the old one.
- The button is named "Sketch: open whiteboard": speech control finds it by the word it shows.
  `SketchButton` takes an optional `disabled`, which Apollo sets while a message is being sent.
