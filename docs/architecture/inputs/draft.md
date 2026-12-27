---
doc: inputs/draft
description: The work of the turn being written, kept in the tab
owns:
  - lib/inputs/draft/dictation.ts
  - lib/inputs/draft/draftStore.ts
  - lib/inputs/draft/insertPhrase.ts
  - lib/inputs/draft/phraseRanges.ts
  - lib/inputs/draft/speech.ts
  - lib/inputs/draft/toRequest.ts
  - lib/inputs/draft/turnDraft.ts
  - lib/inputs/draft/useWorkDraft.ts
  - lib/inputs/draft/workDraft.ts
related: [inputs/contract, inputs/timeline, hoot/input-composer, hoot/chat-home-page]
last_verified: 2026-12-27
stub: false
---

# Work draft (`lib/inputs/draft/`)

## Interface
- `useWorkDraft()` → `WorkDraft` — one per page, connected to `sessionStorage`; it writes at
  once when the tab is hidden and when the page is left.
- `WorkDraft`: `read()` / `subscribe()` (`boardEvents`, `sketch`, `removed`, `returned`,
  `tooLargeToStore`), `turn()` (text, phrases and drawing as of now), `setBoard()`, `remove()` /
  `undoRemoval()` / `forgetRemoved()`, `openClock()`, `isBegun()`, `load(turn, returned?)`, `clear()`,
  `flush()`, `onReplaced(listener)`, and `text`, the ref the `Composer` mirrors its text into: writing
  it is an edit, and the phrases follow.
- Dictation: `startSpeech(caret)`, `addPhrase(phrase)`, `startComposition()` / `endComposition(text)`,
  `undoLastPhrase()`. Those that change the text return where a caret belongs afterwards.
- `TurnDraft` — a whole turn: `WrittenTurn` plus photos. `isEmptyDraft(draft)`.
- `turnToWork(turn, confirmed)` — the `work` of the request, null with too many shapes to send.
- `toSpeech(turn)` — phrases with their times and their words as they stand now; `spokenWords(turn)`
  (sorts a copy with `sort`: it runs on every render of a composer with speech, and older browsers have no `toSorted`).
- `draftStore.ts` — the stored shape `{ text, phrases, segments, boardEvents }` under `hoot_work_draft_v1`.

## Invariants & gotchas
- **A store, not page state.** A stroke renders the composer and never the transcript. The page
  owns it, so an attached sketch survives a visit to Courses, where the composer is unmounted.
- `boardEvents` is the log as it stands; `sketch` is what the last Done attached. A turn carries
  the sketch only.
- Pictures are not stored, as they would exceed the tab's quota. After a reload an attached
  sketch is therefore a draft that is not attached.
- Text alone is not stored: a typed draft behaves as it always has. With a drawing or spoken words the
  text comes back too.
- A phrase goes where the caret was when the microphone was started, after earlier phrases of that
  session; at the end if that place was deleted. The caret the student types with stays.
- Phrases follow an edit found by common prefix and suffix, not by input events, which autocorrect and
  drag and drop report differently. Characters typed against the end of a phrase belong to it.
- A phrase whose words are all deleted is gone with its times: nothing of it is sent.
- Phrases are held while an input method composes. Undo of a phrase is a snapshot, as setting a field
  from code discards the browser's undo history.
- When storage is full the last copy that fitted stays, the student is told, and nothing more is
  written until the draft is cleared.
- `isBegun()` is true with text, ink, or a board or microphone that was opened: a failed turn must not replace it.
- `load()` starts a new clock, and first tells `onReplaced`, which drops a recording and its late words. Any change of the board drops `removed` and `returned`.
- `clear()` is for a turn that was sent and for a page without a student: the tab may be on a shared computer. Removing the sketch keeps the text.
- The clock starts with the first opening of the board or the microphone and resumes after a reload at the last event.
