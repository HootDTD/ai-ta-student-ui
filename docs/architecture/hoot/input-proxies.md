---
doc: hoot/input-proxies
description: 3 speech and Live proxies
owns:
  - app/api/live/observe/route.ts
  - app/api/speech/status/route.ts
  - app/api/speech/token/route.ts
related: [hoot/qa-proxies, inputs/live, inputs/voice-transcriber, inputs/contract]
last_verified: 2026-12-27
stub: false
---

# Input proxies

Three thin route files (shared proxy pattern, [hoot/_index.md](_index.md)).

## Interface (route → backend)
| Route | Method | Backend | Quirk |
|---|---|---|---|
| `/api/speech/status` | GET | `/speech/status` | `{ available }`; asked once per sign-in |
| `/api/speech/token` | POST | `/speech/token` | body `{ notice, search_space_id }`; the answer is a 60-second provider token, so it must never be cached or logged |
| `/api/live/observe` | POST | `/live/observe` | SSE, one event per request: `reaction`, `quiet` or `error`; the body holds a picture of the board, so it must never be logged |

## Invariants & gotchas
- Audio never passes here: the browser sends it to the provider itself.

## Env flags
`AI_TA_API_BASE_URL`.
