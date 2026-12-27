---
doc: inputs/voice-capture
description: The microphone - audio worklet, audio clock, phrase boundaries, microphone conditions
owns:
  - lib/voice/audioClock.ts
  - lib/voice/capture.ts
  - lib/voice/microphone.ts
  - lib/voice/pcm.ts
  - lib/voice/phraseDetector.ts
  - lib/voice/recording.ts
  - lib/voice/signalState.ts
  - lib/voice/wakeLock.ts
  - public/worklets/pcm-capture.js
related: [inputs/voice-transcriber, inputs/voice-ui, inputs/timeline]
last_verified: 2026-12-27
stub: false
---

# Voice capture (`lib/voice/`)

Turns the microphone into 100 ms chunks of 24 kHz audio, phrase boundaries and a name for what is
wrong. Audio lives only in this page's memory.

## Interface
- `createMicrophone(openClock, listeners)` — `open`, `pause(reason)`, `resume`, `release`, `isOpen`;
  one recording at a time. Used by the session only.
- `openRecording(clock, listeners)` — one opened microphone: chunks with audio, level, `Signal`,
  whether a phrase is being spoken, and the times of a phrase that just ended.
- `openCapture(listeners, signal)` — `getUserMedia`, the worklet and the graph, or a
  `CaptureFailure`; the signal releases everything. `onGranted` comes as soon as permission is given,
  before the worklet has loaded.
- `createWakeLock()` — `setHeld(bool)`; keeps the screen on while listening.

## Data flow
`public/worklets/pcm-capture.js` low-passes, resamples and posts a chunk with its frame range, its
level and its energy between 300 and 3,400 Hz. `audioClock` maps frames to page time,
`phraseDetector` says when a phrase ended, `signalState` names the condition shown.

## Invariants & gotchas
- **Every sample is passed on, silence included.** The detector only says "commit now": a wrong guess
  moves a boundary and loses no words.
- A phrase is timed by its speech; nothing heard is no phrase, so silence is never transcribed.
- Speech is 10 dB above a noise floor that falls at once and rises 6 dB a second. A steady tone is
  therefore learned as noise, in tests too.
- Quiet is speech under -45 dBFS for 4 s. Two seconds of exact zeros is `no_input`, which wins.
- The audio clock keeps the smallest offset of the last 5 s, because delivery is only ever late. Ask
  for the time of a phrase when it ends.
- Pause mutes the track and releases it after 60 s; any other pause (hidden tab, mute, unplugged,
  suspended context, 2 minutes without speech) releases it at once and never resumes by itself.
- The context is resumed twice: in the tap, and again after the permission dialog. Not checked on an
  iPad yet. Neither are the level thresholds, on classroom recordings.
- `AbortError` counts as in use, `SecurityError` as unsupported; any other error is a defect and throws.
- A worklet's own request bypasses `page.route`: tests replace it with `replaceWorklet`.
