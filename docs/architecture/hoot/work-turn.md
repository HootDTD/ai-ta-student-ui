---
doc: hoot/work-turn
description: A turn with a sketch or speech in the transcript - sent card, reading and corrections, failures and held drafts, reload
owns:
  - app/styles/inputs.css
  - components/hoot/HeldTurn.tsx
  - components/hoot/ReadingCard.tsx
  - components/hoot/ReadingCorrection.tsx
  - components/hoot/ReadingLine.tsx
  - components/hoot/ReadingText.tsx
  - components/hoot/SentSketch.tsx
  - components/hoot/SentWork.tsx
  - components/hoot/TurnImages.tsx
  - components/hoot/useCorrection.ts
  - components/hoot/useStoredSketch.ts
  - lib/chat/messages.ts
  - lib/inputs/failures.ts
  - lib/inputs/spokenDuration.ts
related: [hoot/chat-home-page, hoot/input-composer, hoot/qa-proxies, inputs/contract, inputs/draft, shared-ui/ui-primitives]
last_verified: 2026-12-26
stub: false
---

# Work turn (`components/hoot/`, `lib/chat/messages.ts`)

What the transcript does with a turn that carries `work`. `send` itself is in
[chat-home-page.md](chat-home-page.md).

## Interface
- `Message` — one transcript row. `work` (`SentWork`) is on the student's row; `reading` and
  `unsaved` are on Hoot's row below it.
- `toMessages(chatId, turns)` — the turns of `GET /api/chats/{id}`. `findStored(turns, question,
  work)` — the reading and answer of a turn whose stream was cut, or null.
- `failureNotice(failure, kind)` — the text for a `WorkFailure` of a sketch, spoken or corrected turn,
  and whether sending again can help. `spokenDuration(speech)` — "0:09".
- `SentWork({ work })` — sketch (at most 288 px high, opens full size at up to twice its size) and
  spoken time. `TurnImages({ attachments })` — the photos.
- `ReadingCard({ reading, actions })` — "What Hoot read": summary, then conflicts, diagram and
  lines under Details, open by itself on a low-confidence line or a conflict. `actions: null` makes
  it read only.
- `HeldTurn({ held, busy, onEdit, onSendAgain, onDelete })` — a turn that is not in the chat.

## What happens to a turn
| Case | Result |
|---|---|
| `interpretation` arrived | The turn is sent. Later failures are errors in Hoot's row |
| `error` before it, a refused or failed request | Nothing was stored: the rows go, the turn returns |
| Stream over with neither (S-5) | The chat is loaded first. Stored: shown as sent, with its reading. Otherwise it returns |
| It returns, composer empty | Text, phrases, photos and sketch go back, with the reason and Send again |
| It returns, another draft begun | `HeldTurn` "Not sent" with Edit, Send again and Delete |
| Edit, Edit and resend, Continue sketch over a draft | That draft becomes a `HeldTurn` "Unsent draft" with Restore and Delete |
| Any of these while recording | The microphone stops first; if words are missing, the draft stays where it is |
| A correction fails | Its rows go. The edited lines are still in their card |

## Invariants & gotchas
- **A correction is a new turn.** The server stores every request as its own turn, so "Use this"
  appends one instead of replacing the first answer; a reload shows the same transcript.
- Only the tab that sent a turn has its strokes (`work.draft`). A loaded turn has the picture, no
  Continue sketch, and a read-only reading.
- The live card shows the picture painted for the theme it was drawn in. A loaded one shows the
  stored picture, dark ink on white, which `[data-stored]` blends into the panel: its paper takes the
  panel's colour and, in the dark theme, its ink turns light and keeps its hue.
- `.sent-sketch` draws its line as an outline: a border would leave its inside off the picture's ratio.
- An `<img src>` cannot carry the bearer token: `useStoredSketch` fetches the picture as a blob.
- `findStored` compares text, ink, speech and corrected lines with the last student turn, both
  sides in the key order of the contract schemas. An identical earlier turn matches, and its
  answer is the right one.
- A spoken turn that could not be stored keeps its words, as they are its text; only their times and the
  reading are lost, and the note says so.
- The server's `[sketched question]` is hidden on a turn with `work`; the report prints "Sketch (no
  typed text)" and the lists of chats "Sketch".
- A line keeps its place when it becomes a field: same padding, and a hidden copy of the text sizes
  the textarea. Its font is 16 px, or iOS zooms in.
- Held turns live as long as the page and are forgotten on sign-out.
