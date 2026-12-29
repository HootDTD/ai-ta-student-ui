---
doc: apollo/_index
description: Apollo student session UI router
owns: []
related: []
last_verified: 2026-12-28
stub: false
---

# apollo — the teach-back surface

Biggest domain. Read [api-client.md](api-client.md) **first** — it is the single
source of every Apollo type + fetcher. Shared chrome, primitives, chat kit,
owl and wait line live in `shell/` and `shared-ui/`.

| Doc | One-liner |
|---|---|
| [session-page.md](session-page.md) | `/apollo` orchestrator (page.tsx + ApolloPageClient) |
| [progress-page.md](progress-page.md) | `/apollo/progress` (page.tsx + ProgressClient) |
| [api-client.md](api-client.md) | `lib/apollo/api.ts` — types + fetchers hub; `bands.ts` — proficiency bands; `chatStream.ts` — SSE turn transport |
| [top-bar.md](top-bar.md) | ApolloTopBar on the shared top bar + class switcher |
| [browse.md](browse.md) | ApolloBrowse courses → concepts → problems picker + ApolloSidebar |
| [chat.md](chat.md) | ApolloChat conversation, transport seam, Ask Hoot, Done guard |
| [chat-dock.md](chat-dock.md) | Turn wait body, coverage tally, finish line, apollo-session.css |
| [echo-guard.md](echo-guard.md) | echoGuard.ts copied-reply detector |
| [grading-progress.md](grading-progress.md) | ApolloGradingProgress staged Done wait |
| [problem-panel.md](problem-panel.md) | ApolloProblemPanel problem pane and narrow bar |
| [session-layout.md](session-layout.md) | apollo-layout.css: two-pane grid, scrolling panes |
| [progress-card.md](progress-card.md) | ApolloProgressCard XP/level figures |
| [report-panel.md](report-panel.md) | ApolloReportPanel band-only scorecard |
| [coverage-celebrations.md](coverage-celebrations.md) | Running-head roll + covered-topics list |
| [error-surface.md](error-surface.md) | ApolloErrorSurface error-code copy |
| [ladder.md](ladder.md) | Apollo stages: wire types, error copy, level slider, stage start, view by stage |
| [problem-levels.md](problem-levels.md) | Staged problem list under the level slider: any problem at any level, and its rules |
| [tutor-chat.md](tutor-chat.md) | ApolloTutorChat: stages 1 to 3 |
| [exam-view.md](exam-view.md) | ApolloExamView: stage 5 |
| [composer-inputs.md](composer-inputs.md) | ApolloComposer: Sketch and Talk in the three composers, both ending as typed text |
| [session-proxies.md](session-proxies.md) | 8 session-lifecycle proxies (incl. the SSE turn stream) |
| [practice-proxies.md](practice-proxies.md) | 5 browse/practice proxies |

## Orchestration spine
ApolloPageClient (session-page) owns session/report/dedup/reset state
and wires nearly every component; `lib/apollo/api.ts` is imported by all of them.

## Cross-cutting invariants
- **Two turn transports, one seam.** Streaming (SSE, default) and blocking; a
  kill switch picks per send and all downstream handling is shared. See
  [chat.md](chat.md) + [feature-flags.md](../shell/feature-flags.md).
- **Band only.** Student surfaces show `bandLabel` words and
  `bandColorKey` colours from `lib/apollo/bands.ts`; never a letter, score,
  percent or points (ARIA included).
- **A grade is running** = `grading || turn.grading`, never `busy`.
- **NO FALLBACKS:** each `ApolloApiError.errorCode` gets explicit copy in
  ApolloErrorSurface; the union mirrors backend `error_code` strings.
- All `/api/apollo/*` proxies share the thin pattern in
  [hoot/_index.md](../hoot/_index.md) (forward Authorization, no-store).
  Cross-domain: `listMyClasses()` uses Hoot's `/api/my-classes`.
