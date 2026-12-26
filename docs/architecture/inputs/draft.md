---
doc: inputs/draft
description: The work of the turn being written, kept in the tab
owns:
  - lib/inputs/draft/draftStore.ts
  - lib/inputs/draft/toRequest.ts
  - lib/inputs/draft/useWorkDraft.ts
  - lib/inputs/draft/workDraft.ts
related: [inputs/contract, inputs/timeline, hoot/input-composer, hoot/chat-home-page]
last_verified: 2026-12-26
stub: false
---

# Work draft (`lib/inputs/draft/`)

## Interface
- `useWorkDraft()` → `WorkDraft` — one per page, connected to `sessionStorage`; it writes at
  once when the tab is hidden and when the page is left.
- `WorkDraft`: `read()` / `subscribe()` (`boardEvents`, `sketch`, `tooLargeToStore`),
  `setBoard()`, `openClock()`, `clear()`, `restore()` (a turn that was not answered), and `text`, the ref the `Composer` mirrors its text into.
- `sketchToWork(sketch)` — the `work` of the request, null with too many shapes to send.
- `draftStore.ts` — the stored shape `{ text, boardEvents }` under `hoot_work_draft_v1`.

## Invariants & gotchas
- **A store, not page state.** A stroke renders the composer and never the transcript. The page
  owns it, so an attached sketch survives a visit to Courses, where the composer is unmounted.
- `boardEvents` is the log as it stands; `sketch` is what the last Done attached. A turn carries
  the sketch only.
- Pictures are not stored, as they would exceed the tab's quota. After a reload an attached
  sketch is therefore a draft that is not attached.
- Text alone is not stored: a typed draft behaves as it always has. With a drawing the text
  comes back too.
- When storage is full the last copy that fitted stays, the student is told, and nothing more is
  written until the draft is cleared.
- `restore()` refuses once another draft was begun: text, ink, or a board that was opened.
- `clear()` is for sign-out and for a turn that was sent. Removing the sketch keeps the text.
- The clock starts with the first opening of the board and resumes after a reload at the last event.
