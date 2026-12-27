---
doc: inputs/live
description: Live - Hoot follows while the student works, when it is asked, what it shows and how it stops
owns:
  - lib/live/impasse.ts
  - lib/live/liveSession.ts
  - lib/live/liveWork.ts
  - lib/live/notice.ts
  - lib/live/observe.ts
  - lib/live/policy.ts
  - lib/live/presence.ts
  - components/live/LiveCard.tsx
  - components/live/LiveNotice.tsx
  - components/live/LivePresenceChip.tsx
  - components/live/LiveRemark.tsx
  - components/live/useLive.ts
  - components/live/useOverflow.ts
  - app/styles/live.css
related: [inputs/draft, inputs/timeline, inputs/contract, inputs/whiteboard-chrome, inputs/voice-ui, hoot/input-composer, hoot/input-proxies]
last_verified: 2026-12-27
stub: false
---

# Live (`lib/live/`, `components/live/`)

Hoot follows a student who is still drawing or speaking and, rarely, says something in text. It never
answers the question: the cited answer comes only from Send.

## Interface
- `useLive(work, courseId, speaking)` → `LiveController` — Live for one composer: what is shown, `press`,
  `ask`, `dismiss`, `setDrawing`, and `outlined`, the shape to outline now. Call it once.
- `LivePresenceChip` — the owl and one word; the one switch.
- `LiveCard` — the last remark, Ask Hoot, and the text after a failure. `row` is for the composer, `stack`
  for a board under 560 px (both take the chip), `panel` for a wider board.
- `LiveNotice` — the notice before first use, version `live-1` (`hoot_live_notice` in this browser).

## Data flow
1. The chip starts following, for this turn only. Send, Edit, Restore, sign-out (`work.onReplaced`) and
   leaving the chat view end it.
2. Four times a second `liveSession` hands the moment to `policy.decide`, a pure function: `wait` or
   `consult`. `impasse` looks for signs that the student is stuck.
3. `observe` reduces the draft with `toWork`, draws the board (768 px), posts to `/api/live/observe` and
   reads one event.
4. `presence` holds the word, the last remark and, for 2 s (4 with reduced motion), Replying and the outline.

## When Hoot is asked
- New work, 3 s without speech or pen, 5 s since the last request. "New" means since the last answer.
- A new activity cancels the request, and nothing is shown while the student speaks or draws. A reply to
  Ask Hoot that arrives then is held until they pause.
- A hint needs Ask Hoot or an impasse (a phrase such as "I'm stuck", or one place erased and redrawn three
  times, within 60 s), at most one in 60 s. The server refuses it otherwise.
- An open hint stays until it is dismissed or replaced; an acknowledgement never replaces it.

## Invariants & gotchas
- **Any failure stops Live at once, without a retry,** and leaves the draft alone: a refusal, an error
  event, a broken stream, 20 s without an answer, or the 61st request of a turn.
- Background requests are invisible: the word stays "Following". "Thinking" shows only after Ask Hoot.
- The picture goes along every time, because the server keeps nothing between requests.
- A hint is announced through the card's status region, and not while the microphone listens.
- A second press where Ask Hoot was pressed never lands on the X of the hint that came. On a board Ask Hoot
  stays put and the X is elsewhere. In the composer a hint lifts the row, so the X stands left of Ask Hoot and
  words come under the pointer.
- On a board the card keeps three lines free (two on a low screen), so a remark does not resize the paper.
- A remark is a button only while its text is cut off, which is measured.
- The chip reserves the width of "Following", so the owl does not move at each reply.
