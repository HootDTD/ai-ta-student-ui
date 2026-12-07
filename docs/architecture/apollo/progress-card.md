---
doc: apollo/progress-card
description: ApolloProgressCard XP level figures and XP meter
owns:
  - components/apollo/ApolloProgressCard.tsx
related: [apollo/api-client, apollo/session-page, apollo/progress-page]
last_verified: 2026-12-06
stub: false
---

# ApolloProgressCard

XP / level / tier figures with a labelled XP meter.

## Interface
default `ApolloProgressCard({progress: StudentProgress|null})`.

## Data flow
**Hardcodes the five XP tiers** (0/300/800/1600/3000 → Apollo
Apprentice/Adept/Scholar/Sage/Archon), computes progress-through-tier and
XP-to-next from `progress.xp_total` and `progress.level`. Renders two `.t-figure`
figures — `progress.title` with "Level N" (· Max), and "N XP" with "N to
{next tier}" or "Highest tier reached" — and a labelled `ui/Meter`
(`role="progressbar"`) for the XP. The root carries `data-level`, `data-max`
and an `aria-label` "{title}, level N, N experience points". Null ⇒
`data-loading="true"`, "Loading your Apollo progress", and a `WaitLine`
"Loading progress…".

## Invariants & gotchas
- The tier table **explicitly mirrors backend
  `apollo/overseer/xp.py::LEVEL_TIERS`** — drift silently miscomputes the bar;
  change both sides together.
- XP is a progress quantity, not a grade, so its number and meter are allowed.
- Consumed by `ApolloPageClient` and `ProgressClient` (which passes the
  `StudentProgressDetailed` superset).

## Related
- [api-client.md](api-client.md), [session-page.md](session-page.md),
  [progress-page.md](progress-page.md), `shared-ui/ui-primitives`.
