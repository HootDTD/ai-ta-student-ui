---
doc: hoot/chat-home-page
description: Hoot chat home page (auth gate, class picker, streaming Q&A, history, report)
owns:
  - app/page.tsx
related: [hoot/chat-shell, hoot/input-composer, hoot/work-turn, inputs/draft, inputs/voice-transcriber, hoot/qa-proxies, hoot/report-viewer-page, shared-ui/chat-kit, shared-ui/math-markdown, shared-ui/entry-chrome, shell/app-chrome, shell/sse-reader, shell/feature-flags, apollo/api-client]
last_verified: 2026-12-27
stub: false
---

# Hoot chat home (`app/page.tsx`)

The main Hoot page (`"use client"`, ~1100 lines) — the single largest file.
Monolith-hub: documented by feature cluster. Presentation pieces are
extracted to `hoot/chat-shell`, `shared-ui/chat-kit`, `shared-ui/entry-chrome`
and `shell/app-chrome`; state and handlers stay here.

## Interface
Default `Page()` — self-contained; no exported symbols.

## Data flow (feature clusters)
1. **Auth gate/bootstrap** — `loadStoredSession` → `ensureActiveSession` →
   save/clear. `!authReady` → `<BootScreen/>`; missing Supabase config or no
   session → `AuthBrand` + `SignInForm` in the `.entry` column.
2. **Courses** — GET `/api/my-classes` (8s `AbortController` timeout,
   auto-select first); errors as a danger `Notice`. Courses are switched from
   the rail or the Courses view; the `TopBar` holds only the sidebar toggle,
   the wordmark and `AppMenu`, so the composer placeholder names the course
   ("Ask anything about {course}…").
3. **Streaming Q&A** — client-generated `chat_id`; `send(draft, confirmed,
   onAccepted)` POSTs `/api/ask/stream` with `{chat_id, search_space_id,
   question, attachments: [{name, mime, data_url}], work?}` (images as base64
   data URLs, max 6 ~5MB, dropzone or paste; `work` with an attached sketch or spoken words). Frames come from the shared
   `readSseFrames` ([sse-reader.md](../shell/sse-reader.md)); this page
   dispatches `status` (sentence → `Transcript` status and the wait row;
   `payload.stage` → a trail word via `HOOT_STAGE_WORDS`), `reasoning` (not
   surfaced), `token` (answer deltas; the first adds "Writing"), `interpretation` (what Hoot read in the work:
   `ReadingCard` above the answer), `answer`
   (`{answer, citations}`), `error` (its message becomes the answer text). Each
   `Message` gets a client-only `id` for stable `Turn` keys. Answers render
   `MathMarkdown kind="model" streaming` over `parseAnswer()`; student turns
   `kind="plain"`; error turns (`isErrorContent`) as a danger `Notice`. Under
   `NEXT_PUBLIC_SHOW_CITATION_PREVIEWS=1` the answer uses `notes={false}` and
   `SourceNotes linkable` renders the single sources list.
   The dock's composer is `HootComposer` ([input-composer.md](input-composer.md)). The page
   owns the work draft (`useWorkDraft`), so text and sketch survive the Courses and Chats
   views, and clears it on Send, on sign-out and when it opens without a session (signed out in Apollo, or
   expired). A turn that ends after its student signed out gives nothing back to whoever signed in next. `send` takes a whole `TurnDraft`, because the
   composer, a held turn and a correction all send; `onAccepted` clears whichever it came from.
   With a sketch or speech, tokens before the reading are not shown, a second send waits for the first, and
   failures go through `giveBack` and `recover` as [work-turn.md](work-turn.md) describes.
   `compose` puts a turn into the composer and sets the draft that was there aside; `replaceDraft` ends
   a recording before it. `useSpeechAvailable` is asked here, once, and passed down.
4. **Layout** — `HootShell` (rail / top bar / scroller / dock),
   `HootHistoryRail`, follow-mode scrolling (re-pins when within 80px of the
   bottom; `JumpToLatest` otherwise; a scroller made shorter by a growing dock keeps its end in
   view; opening a line for correction stops following; it relies on two rules of `shell.css` and `hoot.css`,
   see [chat-shell.md](chat-shell.md); test: `follow`), empty state `Owl pose="wave"` with
   "Sketch it" and, where speech is available, "Talk it through". An open chat has a
   visually hidden `h1`, "Chat about {course}". Only the
   latest Hoot turn carries the owl. `view` (`'chat' | 'courses' | 'chats'`)
   swaps the main column: `HootCourses` / `HootChats` replace the transcript
   and no `dock` is passed. The scroller is shared: a non-chat view opens at
   its top, the chat returns pinned to its end.
5. **History & navigation** — GET `/api/chats` (no `search_space_id`: every
   chat, each with its course) once per token and after each send (filters
   `turn_count>0`). `handleSelectClass` (rail row or card) switches course
   and starts a fresh chat there (the current course keeps its open chat);
   `handleNewChat` and `handleLoadChat(chatId, classId)` (GET
   `/api/chats/{chat_id}`, also selects the chat's course) return to
   `view='chat'`. `handleOpenCourses` shows the cards; `handleOpenChats(id |
   null)` shows past chats with `chatsFilter` set (rail "Chats" = all, "View
   all" and a card's count = that course). "Teach Apollo" pushes
   `/apollo?class={id}`. Delete ⇒ DELETE. The rail starts open at ≥1200px;
   rail actions close it only in sheet mode (`sheetIsModal()`).
6. **App menu** (`AppMenu app="Hoot"`) — theme, sign out, and **"Generate
   report"** = a client-side printable HTML doc (declaration + prompt list +
   conversation log + unique citations + Monash acknowledgement; a turn without
   text reads "Sketch (no typed text)") opened in a
   new tab that auto-prints; uses its own `mdToHtml`, not `MathMarkdown`.
7. **APOLLO_ONLY** — signed-in users are `router.replace`'d to
   `/apollo?class={first class}` (via `listMyClasses`) behind a `BootScreen`;
   the Hoot chat never renders.

## Invariants & gotchas
- The "Teach Apollo what you just learned" hand-off is commented out in the
  render tree; its handler was removed as dead code.
- The client "Generate report" flow is separate from the backend report viewer
  (`report-viewer-page.md`); nothing links the two.
- One live region (the `Transcript` status); wait visuals are `aria-hidden`.

## Env flags
`AI_TA_API_BASE_URL` (via proxies), `NEXT_PUBLIC_SHOW_CITATION_PREVIEWS`,
`NEXT_PUBLIC_APOLLO_ONLY`.

## Related
- [chat-shell.md](chat-shell.md), `shared-ui/chat-kit`, `shared-ui/math-markdown`,
  `shared-ui/entry-chrome`, `shell/app-chrome`.
- [qa-proxies.md](qa-proxies.md) — the transport.
- [feature-flags.md](../shell/feature-flags.md) — APOLLO_ONLY.
