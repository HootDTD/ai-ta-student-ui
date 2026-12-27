---
doc: inputs/_index
description: Whiteboard, speech and Live inputs router
owns: []
related: []
last_verified: 2026-12-27
stub: false
---

# inputs — whiteboard, speech and Live

Two extra ways to ask Hoot: draw, speak, or both on one clock, sent together as
one turn. Both are on the chat home (`hoot/input-composer`) and are sent, read and shown
with the turn (`hoot/work-turn`). While the student works, Hoot can follow along (`live.md`). Codes such as
`TL-3` in these leaves and in test names are the criterion ids of the design spec
named in the input-modes port plan (`docs/_archive/plans/`). Browser tests are in `tests/e2e/`, as
[build-config](../shell/build-config.md) describes; a new state of an input goes into `tests/e2e/surfaces/`,
which axe and the review pictures share.

| Doc | One-liner | Owns |
|---|---|---|
| [contract.md](contract.md) | Shapes and limits of a work turn, speech and Live | `lib/inputs/contract/*` |
| [draft.md](draft.md) | The work of the turn being written, kept in the tab | `lib/inputs/draft/*` |
| [timeline.md](timeline.md) | One clock for drawing and speech, reduced to the wire | `lib/inputs/timeline/*` |
| [whiteboard-engine.md](whiteboard-engine.md) | Board state, history, commands | `lib/whiteboard/{board,scene,history,…}` |
| [whiteboard-tools.md](whiteboard-tools.md) | What each tool does with a contact | `lib/whiteboard/tools/*` |
| [whiteboard-input.md](whiteboard-input.md) | Pen, touch, mouse and keys | `lib/whiteboard/pointer*`, input hooks |
| [whiteboard-render.md](whiteboard-render.md) | Painting, themes, the three pictures | `lib/whiteboard/{render,palette,stroke,export}` |
| [whiteboard-chrome.md](whiteboard-chrome.md) | The modal, tool strip, popovers, `whiteboard.css` | `components/whiteboard/*` |
| [voice-capture.md](voice-capture.md) | Microphone, phrase boundaries, conditions | `lib/voice/{capture,recording,…}`, `public/worklets/*` |
| [voice-transcriber.md](voice-transcriber.md) | One spoken session and its provider socket | `lib/voice/{voiceSession,transcriber,…}` |
| [voice-ui.md](voice-ui.md) | Talk, voice bar, caption, notice, `voice.css` | `components/voice/*` |
| [live.md](live.md) | Hoot following along: when it asks, what it shows | `lib/live/*`, `components/live/*`, `live.css` |
| [dom-helpers.md](dom-helpers.md) | Back entry, popover placement, object URLs | `lib/inputs/dom/*` |

## Cross-cutting invariants
- Raw audio is never stored and no Hoot endpoint accepts it.
- There is no feature flag. Speech hides itself when the server reports it
  unavailable; that is configuration. Live has no such check: when the server cannot
  answer, it stops and says so.
