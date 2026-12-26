---
doc: inputs/_index
description: Whiteboard, speech and Live inputs router
owns: []
related: []
last_verified: 2026-12-26
stub: false
---

# inputs — whiteboard, speech and Live

Two extra ways to ask Hoot: draw, speak, or both on one clock, sent together as
one turn. Only the shared pure code exists so far; no page uses it yet. Codes such as
`TL-3` in these leaves and in test names are the criterion ids of the design spec
named in the input-modes port plan (`docs/_archive/plans/`).

| Doc | One-liner | Owns |
|---|---|---|
| [contract.md](contract.md) | Shapes and limits of a work turn, speech and Live | `lib/inputs/contract/*` |
| [timeline.md](timeline.md) | One clock for drawing and speech, reduced to the wire | `lib/inputs/timeline/*` |

## Cross-cutting invariants
- Raw audio is never stored and no Hoot endpoint accepts it.
- There is no feature flag. Speech hides itself when the server reports it
  unavailable; that is configuration.
