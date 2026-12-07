---
doc: hoot/report-viewer-page
description: Backend AI-use report viewer page and report-viewer.css
owns:
  - app/report/[id]/page.tsx
  - app/styles/report-viewer.css
related: [hoot/report-proxies, shell/auth-client, shared-ui/math-markdown, shared-ui/ui-primitives]
last_verified: 2026-12-06
stub: false
---

# Report viewer (`app/report/[id]/page.tsx`)

Backend-generated AI-use report viewer (`"use client"`) at `/report/[id]`,
laid out as a document page: `.shell > .main > TopBar + .scroller > .folio`.

## Interface
Default `ReportPage()` — reads `id` from `useParams`.

## Data flow
Auth bootstrap (`ensureActiveSession`), then GET `/api/reports/ai-use/{id}` with
`Bearer` → `{markdown, jsonld, model_fingerprint, prompt_hashes, chat_id,
created_at}`. Loading is a `WaitLine` ("Checking session…" / "Loading…"). The
body renders `markdown` via `<MathMarkdown kind="model" cite={false}>` (react-markdown is no
longer imported directly). Notices (`ui/Notice` in `AnimatePresence`): auth
and export errors (danger, `role="alert"`), a truncation warning when
`jsonld.evidence.truncated` (`role="status"`), load errors. `(#turn-N)` anchors
in the markdown become a "Prompts log" link list (deduped, capped at 12). A
`.band` colophon holds a `dl.rows` of chat id, created date
(`Intl.DateTimeFormat` medium date + short time; raw string if invalid),
models and prompt hashes. Actions: Copy (label rolls to "Copied"), download
`.md`/`.json` (client `Blob`), Export PDF via GET
`/api/reports/ai-use/{id}/pdf`. They sit in `.topbar__desktop`; below 680px a
`⋯` `ui/Menu` in `.topbar__mobile` offers the same four with the same handlers.
Styles: `app/styles/report-viewer.css`.

## Invariants & gotchas
- **Nothing in the app currently links here** — the chat page's "Generate
  report" is the separate client-side printable one; the POST-create proxy
  exists but no page calls it.
- Export failures show a danger `Notice` (formerly `alert()`).

## Related
- [report-proxies.md](report-proxies.md), [auth-client.md](../shell/auth-client.md),
  `shared-ui/math-markdown`.
