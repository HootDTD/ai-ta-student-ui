---
doc: hoot/_index
description: Hoot QA pages + proxies router (documents shared proxy pattern)
owns: []
related: []
last_verified: 2026-12-27
stub: false
---

# hoot — the RAG-QA surface + /api proxies

| Doc | One-liner | Owns |
|---|---|---|
| [chat-home-page.md](chat-home-page.md) | The big multi-purpose home (auth, class picker, streaming Q&A, history, report) | `app/page.tsx` |
| [chat-shell.md](chat-shell.md) | Hoot layout shell, sidebar, Courses and Chats views, staged thinking body | `components/hoot/{HootShell,HootHistoryRail,HootCourses,HootChats,HootThinking}`, `hoot.css` |
| [input-composer.md](input-composer.md) | The composer with the whiteboard, its tile, dictation and Live | `components/hoot/{HootComposer,Sketch*,useSketch*,useSpeech,loadBoard}` |
| [work-turn.md](work-turn.md) | A sketch turn in the transcript: sent card, reading, corrections, failures, reload | `components/hoot/{Sent*,Reading*,HeldTurn,…}`, `lib/chat/messages.ts`, `inputs.css` |
| [join-page.md](join-page.md) | Invite-link redemption | `app/join/[code]/page.tsx` |
| [report-viewer-page.md](report-viewer-page.md) | Backend AI-use report viewer | `app/report/[id]/page.tsx`, `report-viewer.css` |
| [qa-proxies.md](qa-proxies.md) | 9 ask/chats/classes/materials proxies | `ask`, `ask/stream`, `chats`, `chats/[chat_id]`, `chats/[chat_id]/turns/[turn_id]/sketch`, `classes`, `my-classes`, `materials/file-url`, `materials/section` |
| [input-proxies.md](input-proxies.md) | 3 speech and Live proxies | `live/observe`, `speech/status`, `speech/token` |
| [enrollment-proxies.md](enrollment-proxies.md) | 2 invite-links proxies | `invite-links/resolve/[code]`, `invite-links/redeem/[code]` |
| [report-proxies.md](report-proxies.md) | 2 reports/ai-use proxies | `reports/ai-use/[id]`, `reports/ai-use/[id]/pdf` |

`components/hoot/SignInForm.tsx` is shared with the join page and documented in
`shared-ui/entry-chrome`.

## Shared proxy pattern (all 32 `app/api/**` handlers, hoot + apollo)
Every proxy leaf references this — the leaf lists only route→backend path plus
per-route quirks. Each handler: declares `runtime = "nodejs"`; reads
`AI_TA_API_BASE_URL` (**500** if missing; trailing slashes stripped); forwards
the request body + the incoming `Authorization` header **verbatim**; streams
`resp.body` back with `Cache-Control: no-store`; adds **no** auth of its own.
Next-15 route params are `Promise`-typed (`await ctx.params`).

## Cross-domain note
`/api/my-classes` (owned here, in `qa-proxies.md`) is also the transport for
Apollo's `listMyClasses()` / `ApolloTopBar` class switcher.
