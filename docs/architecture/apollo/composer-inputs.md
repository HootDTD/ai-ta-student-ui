---
doc: apollo/composer-inputs
description: ApolloComposer — Sketch and Talk in Apollo's three composers; a sketch is read into the text box, speech is dictated into it, and the level gets typed text
owns:
  - components/apollo/ApolloComposer.tsx
  - components/apollo/ApolloSketchTile.tsx
  - components/apollo/useSketchReading.ts
  - lib/inputs/reading/readSketch.ts
  - lib/inputs/reading/readingText.ts
  - app/api/work/read/route.ts
related: [apollo/chat, apollo/tutor-chat, apollo/exam-view, hoot/input-composer, inputs/draft, inputs/voice-ui, shared-ui/chat-kit]
last_verified: 2026-12-27
stub: false
---

# Sketch and Talk in Apollo

Apollo's levels take a typed message and check it as one. So neither input reaches
a level as work: **both end as text in the box**, the student checks it, and Send
sends the typed message the level always got. No Apollo route, check or stored
turn knows about a sketch or speech, and the drawing is not kept.

## Interface
- **`ApolloComposer`** (`forwardRef<ComposerHandle>`) — drop-in for `Composer` in
  `ApolloChat`, `ApolloTutorChat` and `ApolloExamView`. Takes `Composer`'s props
  plus `courseId` (the session's `search_space_id`; `null` hides Sketch and Talk)
  and a required `draftStore`, the parent's mirror of the text. It owns a
  `WorkDraft` that is not kept in the tab: the parent's mirror is what survives the
  composer being unmounted while a grade runs.
- **Talk** is `useSpeech` and the voice components of the chat home, unchanged:
  phrases go into the text at the caret. Send first waits for the last words.
  Talk shows only when `/api/speech/status` says speech is available.
- **Sketch** opens the same whiteboard. Done (or "Read into my answer" on the
  tile) calls `useSketchReading.read`: `POST /api/work/read` with the sketch and
  its ink, no speech. On success `readingToText` is appended to the text
  (`appendToDraft`), the board is emptied and a notice says to check the text,
  naming how many lines the reader was unsure of. Send is disabled while it reads.
- `requestSketchReading(courseId, work, signal)` → the reading, or
  `unreadable` (422 `sketch_unreadable`), `busy` (429), `failed`, `cancelled`.
- `readingToText` — one line per written line, then `Drawing: …`. The backend is
  told to write mathematics as typed, not LaTeX, because the text is checked as an
  answer.
- `app/api/work/read/route.ts` — bearer-forwarding proxy to `POST /work/read`.

## Invariants & gotchas
- A read is abandoned when the board is reopened, the sketch is removed or the
  composer unmounts; an abandoned read changes nothing.
- A sketch that was not read stays in the tray with its notice. Only `failed` and
  `busy` offer "Try again"; an unreadable or empty one must be changed first.
- The notices never show the server's text.
- Live following (`useLive`) is not part of this composer.
- The mock serves `POST /work/read` (`…/set?reading=on|unreadable|empty|429|502`);
  `tests/e2e/apollo-inputs.spec.ts` covers the Guided level.
