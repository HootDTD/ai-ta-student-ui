---
doc: hoot/input-proxies
description: 2 speech proxies
owns:
  - app/api/speech/status/route.ts
  - app/api/speech/token/route.ts
related: [hoot/qa-proxies, inputs/voice-transcriber, inputs/contract]
last_verified: 2026-12-26
stub: false
---

# Input proxies

Two thin route files (shared proxy pattern, [hoot/_index.md](_index.md)).

## Interface (route → backend)
| Route | Method | Backend | Quirk |
|---|---|---|---|
| `/api/speech/status` | GET | `/speech/status` | `{ available }`; asked once per sign-in |
| `/api/speech/token` | POST | `/speech/token` | body `{ notice, search_space_id }`; the answer is a 60-second provider token, so it must never be cached or logged |

## Invariants & gotchas
- Audio never passes here: the browser sends it to the provider itself.

## Env flags
`AI_TA_API_BASE_URL`.
