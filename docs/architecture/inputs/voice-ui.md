---
doc: inputs/voice-ui
description: Talk, the voice bar, the words being spoken, the first-use notice and their texts
owns:
  - components/voice/BoardSpeech.tsx
  - components/voice/VoiceBar.tsx
  - components/voice/VoiceButton.tsx
  - components/voice/VoiceConsent.tsx
  - components/voice/VoiceHeader.tsx
  - components/voice/VoiceNotice.tsx
  - components/voice/VoiceWords.tsx
  - components/voice/useLevelMeter.ts
  - components/voice/useShownState.ts
  - components/voice/useVoice.ts
  - components/voice/useVoiceControls.ts
  - components/voice/voiceAlert.ts
  - lib/voice/levelMeter.ts
  - lib/voice/messages.ts
  - lib/voice/notice.ts
  - app/styles/voice.css
related: [inputs/voice-transcriber, inputs/voice-capture, inputs/whiteboard-chrome, hoot/input-composer, shared-ui/ui-primitives]
last_verified: 2026-12-28
stub: false
---

# Voice UI (`components/voice/`)

## Interface
- `useVoice(options)` → `VoiceController` — the one session, for the composer and the board alike.
  `shown` is the state as displayed; `progress` and `level` change too often for React state.
- `useVoiceControls(voice, offered)` → `VoiceControls` — what a press of the mic does, Alt+M, and the
  acceptance of the notice. Call it once: it owns the shortcut. The shortcut is only taken while speech is
  offered and supported; otherwise the key is the student's (on a Mac, Option+M types µ).
- `VoiceButton` — Talk, and the only Stop, in the composer's row or on the board (`place`). Its red square
  means a live microphone and nothing else; permission, starting and finishing show `.voice-busy`.
  An optional `disabled` makes a press do nothing (`aria-disabled`, so it keeps its focus).
- `VoiceHeader` — bar and two-line caption, for the `Composer`'s `header`.
- `VoiceNotice` — errors above the composer, with Try again, Resume, or Send and Edit.
- `BoardSpeech` — errors, the last two lines of text (a press opens them to 40% of the height), the
  bar and Talk, for `Board`'s `speech`.
- `VoiceConsent` — the notice before the first permission prompt, version `voice-2`, in `BoardConsent`.

## Look
Flat, on the design system's tokens. Live is a square in `--danger-solid` plus the word "Listening".
The meter draws the real level, never a loop; with reduced motion it is five steps.

## Invariants & gotchas
- **A new notice text needs a new version** in `notice.ts`, the contract and the backend; everyone is
  asked again. Acceptance is per browser (`hoot_voice_notice`), and is not a consent record.
- `VoiceStatus` is the only live region of speech and stays mounted. The caption and the hints (quiet, long
  silence, still there?) are outside every live region, or a screen reader would talk into the microphone.
- A hint takes the caption's place between phrases, so nothing moves when it comes and goes.
- A wait shows only when it lasts (200 ms for permission, 400 ms for starting and finishing); until
  then the previous state stays. The controls follow the real state at once.
- A control that disappears when pressed gives focus to the mic.
- The meter has `width: 0` and grows by flex: `drawBars` sets the canvas's own width, which would
  otherwise keep the composer from shrinking again.
- The text field's top edge fades under the bar, so scrolled text is not cut through a line.
- On a phone's board a long reason for a pause takes the place of the meter and the timer.
- "Turn off voice" is in the bar's options and not beside Talk: a phone's row has no room for it.
- In a window under 480 px high (a phone on its side) the caption is one line, and Hoot's row and the voice bar
  share one (`.composer-inputs`), so Stop and Send stay in the window. Test: `composer-together`.
- The placeholder is hidden while there is a caption: two grey lines would read as one transcript.
- iPad Safari calls itself a Mac; the advice for a blocked microphone tells them apart by touch points.
