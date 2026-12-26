---
doc: inputs/contract
description: Zod schemas and types for work turns, speech, Live and the board log
owns:
  - lib/inputs/contract/askEvents.ts
  - lib/inputs/contract/askRequest.ts
  - lib/inputs/contract/board.ts
  - lib/inputs/contract/chatWork.ts
  - lib/inputs/contract/index.ts
  - lib/inputs/contract/limits.ts
  - lib/inputs/contract/live.ts
  - lib/inputs/contract/phrases.ts
  - lib/inputs/contract/sketch.ts
  - lib/inputs/contract/speech.ts
related: [inputs/timeline, hoot/qa-proxies]
last_verified: 2026-12-26
stub: false
---

# Input contract (`lib/inputs/contract/`)

The shapes the inputs exchange with the server, and those kept in the tab. Data is
parsed here where it enters the app and trusted afterwards. No React, no requests.

## Interface
- `askRequestSchema` — body of `POST /api/ask/stream`; `work` holds the sketch,
  timed speech and ink timeline. `Work`, `SketchImage`, `SpeechItem`, `InkItem`.
- `askEventSchema` — any event of the answer stream. `Interpretation` is a
  `Reading` plus `saved` (false: answered, but the drawing was not stored).
- `chatWorkSchema` — `work` on a user turn of `GET /api/chats/{chat_id}`; the
  image itself has its own endpoint. `SKETCHED_QUESTION` is the text stored for a turn without any.
- `speechStatusSchema`, `speechTokenRequestSchema`, `speechTokenSchema`.
- `observeRequestSchema`, `liveEventSchema` (`reaction`, `quiet`, `error`).
- `boardEventSchema`, `segmentSchema`, `phraseRangeSchema` — a draft restored
  from the tab's storage. `Shape` is anything drawn, in board units.
- `Sketch` — the board log at the last Done with its three renders, and the theme they
  were painted for (`side`).
- `limits` — the numbers validation and the board export share.

## Fixtures
`tests/fixtures/contract/` is the same set as the backend's
`tests/inputs/fixtures/contract/`, plus `work.sketch-too-large.json` (over that
repository's 1 MB file limit); change both together. `ask.*` and `work.*` are
request bodies (each `work.*` breaks the one rule in its name; `ask.nothing-asked`
is a 400), `event.*` one event's data, `steps.*.sse` whole responses. The test fails
on a fixture nobody reads. The mock backend serves from them too.

## Invariants & gotchas
- An issue whose path is `event` means an unknown event name, to be ignored; any
  other issue is a malformed event.
- `error.code` is only sent on work turns. There `message` is one fixed string per
  code beginning `[error] `, which the chat home keys on.
- Schemas list only the fields the inputs read; a citation keeps its other keys.
- The PNG check compares base64 text: the signature always encodes to `iVBORw0KGgo`.
- A text shape stores its measured `w` and `h`, because pure code cannot measure fonts.
