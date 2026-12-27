---
doc: inputs/voice-transcriber
description: One spoken session - token, provider socket, phrase order, reconnecting, the ten minutes
owns:
  - lib/voice/availability.ts
  - lib/voice/connection.ts
  - lib/voice/phraseQueue.ts
  - lib/voice/realtimeEvents.ts
  - lib/voice/realtimeSocket.ts
  - lib/voice/speechToken.ts
  - lib/voice/store.ts
  - lib/voice/transcriber.ts
  - lib/voice/useSpeechAvailable.ts
  - lib/voice/voiceSession.ts
  - lib/voice/voiceState.ts
related: [inputs/voice-capture, inputs/voice-ui, inputs/contract, hoot/input-proxies]
last_verified: 2026-12-27
stub: false
---

# Voice transcriber and session (`lib/voice/`)

Audio goes straight from the browser to the provider (`wss://api.openai.com/v1/realtime`) on a
60-second token; Hoot's servers never see it. No React here except `useSpeechAvailable`.

## Interface
- `createVoiceSession({ courseId, openClock, onPhrase })` — `state` and `progress` (stores), `level`,
  `start`, `pause`, `hide`, `stop`, `reset`. `stop` releases the microphone at once and resolves
  `complete`, or `incomplete` after 4 s; it is safe in any state and twice. `reset` ends the turn:
  outstanding words are dropped and the ten minutes come back.
- `VoiceState` — what the student is told; `isSessionOpen(state)`; `isRecording(state)`: the microphone is live.
  `requesting` ends with the permission; `connecting` covers the loading of the audio code.
- `useSpeechAvailable(signedIn)` — asks `/api/speech/status` once per sign-in. No answer, no Talk.
- `requestSpeechToken(courseId, signal)` — a token, or `unavailable`, `busy`, `connection_lost`.

## Data flow
1. The first chunk, not the tap, opens the connection: token, then socket. Chunks queue until it is ready.
2. The end of a phrase is a commit. The provider confirms commits in order, so the oldest unconfirmed
   phrase owns the next `item_id`; texts are matched by it and delivered in spoken order.
3. `onPhrase` gets `{ id, t0, t1, text }` on the turn's clock. Deltas are the caption only.

## Invariants & gotchas
- `pause` does nothing until audio arrives: before that there is only Stop.
- **An error, a failed phrase or a malformed event replaces the connection** and resends everything not
  final: one path for every failure, nothing lost silently. Four retries, 1 to 8 s apart, counted from
  the last final phrase. After that the audio stays queued for the next `start` or `stop`.
- The token travels as a subprotocol, as browsers cannot set headers on a socket.
- The socket is kept through a pause, for the same 60 s as the microphone: a new one costs a token.
- 401, 403 and 5xx read as `unavailable`: the student can do nothing about them.
- That the provider accepts the session and keeps an idle socket is unverified without a key.
