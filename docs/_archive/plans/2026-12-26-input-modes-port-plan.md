# Port plan: whiteboard and speech inputs into the live repositories

> **Placement:** this is an implementation plan, so it lives in `docs/_archive/plans/` with a date
> prefix, per the workspace doc contract (`ai-ta-backend/docs/_archive/README.md`: transient
> markdown is never left loose in a `docs/` root and never placed in `architecture/`). It was asked
> for at `docs/input-modes/PORT_PLAN.md`; that path is not allowed by the contract. `_archive/` is
> not linted and takes no frontmatter (same as the two run logs beside it). Durable facts graduate
> into `docs/architecture/**` leaves in the package that builds them. One plan serves both
> repositories; backend workers read it here.

Written 2026-12-26. Source build: `/home/user/AI-TA`, branch `claude/adoring-fermat-bkapm9`
(read-only reference). Targets: `ai-ta-student-ui` and `ai-ta-backend`, branch
`claude/adoring-fermat-bkapm9` cut from `staging`, one pull request each into `staging`.
Criterion ids (`W-21`, `S-5`) are those of the source `docs/input-modes/SPEC.md`.

Nothing in this plan has been built or run in the targets. Read here: both `CLAUDE.md` files, the
shared-architecture docs, the UI leaves for chat home, chat shell, chat kit, primitives, design
system, theme and motion, flags, SSE reader, QA proxies and build config, the backend leaves for
http-server, chats, database, session, CI, model pins and the structured caller, then the code they
own, then the source build and its three documents.

## 0. Decisions that shape everything

| Topic | Decision |
|---|---|
| Flags | None. `NEXT_PUBLIC_HOOT_INPUTS`, its `off/steps/live` builds, `LIVE_ENABLED`, `HOOT_HARNESS`, `check-bundle.mjs` and the per-tier test matrix are not ported. Whiteboard, speech and Live are part of the chat home for every signed-in student. Nothing is added to `lib/flags.ts` |
| Honest degradation | Speech shows only when `GET /speech/status` says `available: true`: the server holds `OPENAI_SPEECH_API_KEY` or, failing that, the `OPENAI_API_KEY` it already requires at startup, so Talk is on wherever the backend runs (owner question 5). Live uses the main key; any Live failure reads "Not following" and Send still works (T-3) |
| Identity | The target's Supabase bearer token and `resolve_auth_context`. The source's proxy key, signed session cookie, `middleware.ts` and client-address header are dropped |
| History | The target's server-side chat memory. The source's `context` request field (last three turns) is dropped |
| Storage | The backend writes drawings, timed transcript segments, the ink timeline, the sketch image and Hoot's reading beside the chat turn. The browser never writes to Supabase. Raw audio is never stored and no endpoint accepts it |
| Design | The target's flat paper-and-ink system: its tokens, primitives, motion constants, light and dark themes. The source's dark tokens, radii, elevation and springs are not imported |
| Target rules that override the source build | Scope enforcement and citation-marker generation are never bypassed (backend `CLAUDE.md`). The source skipped the `not_relevant` short-circuit and the marker pass for sketch and speech turns; the port keeps both (owner question 2) |
| Existing behaviour | Typed and photo questions, citations, chats, Apollo, reports and auth are unchanged. The source's hardening of the old page (Stop button, image re-encoding to 300 KB, 4 MB body cap on `/ask/stream`, loud vision failures, model default changes) is not ported, because each would change what staging does today for a typed or photo turn |
| Naming | Target conventions: PascalCase feature-prefixed components (`Board*`, `Voice*`, `Live*`), camelCase `lib` files, snake_case Python modules, conventional commits |
| Code standard | `/home/user/AI-TA/docs/research/05-code-standards.md` for new files (least code, no speculative options, errors surfaced, files under 200 lines, no comments that restate code). Existing target files keep their own style; they are edited, not rewritten |

### 0.1 Wire contract in target form

Both tracks build to this. Each track copies `/home/user/AI-TA/contracts/fixtures/*` and applies
exactly these changes; the last package of each track diffs the two copies.

`POST /ask/stream` request: the target's fields (`chat_id`, `search_space_id`, `question`,
`attachments`) plus optional `work`. `work` is declared on `AskStreamRequest(AskRequest)`, used by
`/ask/stream` only; `POST /ask` does not declare it and the UI never sends it there:

```jsonc
"work": {
  "sketch": { "data_url": "data:image/png;base64,...", "width": 1536, "height": 1024 },  // null for speech only
  "speech": [{ "id": "s1", "t0": 1200, "t1": 5400, "text": "water enters here" }],
  "ink": [{ "id": "k1", "t0": 1500, "t1": 2300, "kind": "arrow", "color": "blue",
            "bbox": [0.10, 0.42, 0.31, 0.47], "text": null, "removed_at": null, "carried": false }],
  "confirmed_reading": null   // or { "lines": [str], "diagram": [str] }
}
```

Limits (422 before the stream opens): sketch is a PNG by signature, at most 1,500,000 bytes
decoded and 2,048 px on an edge; at most 2,000 ink items and 500 segments; `t0 <= t1`; no time
over 3,600,000 ms; `ink` without `sketch` is refused. A turn with `work` and an empty `question`
is accepted. `class` and `context` are not sent.

SSE events: the target's `status`, `reasoning`, `token`, `answer`, `error`, plus:

| Event | Payload | Rule |
|---|---|---|
| `status` | `stage: "understanding"` | New stage, sent first on a `work` turn |
| `interpretation` | `{ summary, lines: [{ text, confidence: "high" \| "low" }], diagram: [str], conflicts: [str], saved: bool }` | Once per `work` turn, before the first `token`. `saved` is false when the turn was answered but its drawing and transcript could not be stored |
| `error` | adds `code: "invalid_attachment" \| "sketch_unreadable" \| "pipeline_failed"` | On `work` turns `message` is one fixed string per code that begins `[error] ` (the page's `isErrorContent` keys on that prefix, live and after reload), never `str(e)`; the same string is what the assistant turn stores. Typed and photo turns keep today's payload |

The `: ping` comment of the source is not ported (token events already keep the stream busy).

`GET /speech/status` -> `{ "available": bool }`. `POST /speech/token` with
`{ "notice": "voice-2", "search_space_id": int }` -> `{ "token": "ek_...", "expires_at": int }`,
`Cache-Control: no-store`; 401 unauthenticated, 403 `notice_required` or not a course member,
429 `rate_limited`, 503 `speech_unavailable`.
`POST /live/observe` as in the source plus `search_space_id` (`seq`, `asked`, `impasse`, `work`,
`recent_reactions`; SSE `reaction`, `quiet`, `error`); 401 unauthenticated, 403 not a course
member, 413 over 4,000,000 bytes, 429 over limit.
All three take `Authorization: Bearer`. Sign-up is open, so the two endpoints that spend the
provider key also run the course-membership check `/ask` runs (same bar, including its
first-access student enrolment); the page always has `selectedClassId` when the composer is usable.
`/speech/status` is authenticated only.

`GET /chats/{chat_id}`: a user turn that had work gains
`work: { speech, ink, sketch: { width, height } | null, reading }`. The image itself is
`GET /chats/{chat_id}/turns/{turn_id}/sketch` (`image/png`, owner only, 404 otherwise).

Fixture changes: `ask.*.json` gain `chat_id` and `search_space_id` and lose `class` and `context`;
`event.interpretation.json` and the `steps.*.sse` files gain `saved`; `classes.json` is dropped;
`chat.with-work.json` is new. Backend copy: `tests/inputs/fixtures/contract/`. UI copy:
`tests/fixtures/contract/`.

## 1. Gap table

### 1.1 Student UI (`/home/user/AI-TA/ai-ta-ui`)

| Source | Target equivalent | Decision |
|---|---|---|
| `modules/design` (tokens, motion, Sheet, Popover, Notice, IconButton, choice sheet) | `app/styles/tokens.css`, `lib/motion.ts`, `components/ui/{Sheet,Popover,Menu,Notice,Disclosure,ConfirmInline}`, `.btn`, `.icon-btn`, `MotionRoot` | **Drop** in favour of the target's. Port only what has no equivalent, adapted into `lib/inputs/dom/`: `useKeyboardInset`, `useEscape`, `useObjectUrl`, `keepFocus`, `sheetHistory` (Back closes the board). The board gets its own full-viewport `<dialog>` (`BoardDialog`) because `ui/Sheet` becomes an in-layout rail at 1200 px |
| `modules/contract` | none | **Port adapted** to `lib/inputs/contract/` with the changes of 0.1. `classes.ts` dropped. Adds the `zod` dependency |
| `modules/timeline` | none | **Port as is** to `lib/inputs/timeline/` |
| `modules/draft` | `Composer` owns the text draft; the page owns photo attachments | **Port adapted** to `lib/inputs/draft/`: clock, phrase ranges, phrase insertion, dictation, draft store, `toRequest`, `fromTurn`. **Dropped:** `image-encode.ts`, `data-url.ts`, the photo half of the draft (photos stay as on staging). Store key `hoot_work_draft_v1`, cleared on Send, Delete and sign-out |
| `modules/proxy` (forward, session cookie, client address) and `middleware.ts` | the shared proxy pattern in `hoot/_index.md`; Supabase bearer | **Drop.** Three new route files follow the target pattern |
| `modules/whiteboard` | none | **Port adapted:** pure engine to `lib/whiteboard/` as is (scene, history, geometry, stroke, export, pointer policy, tools, with their 19 unit tests); React parts to `components/whiteboard/` restyled on target tokens for both themes; `palette.ts` gains a light-theme and a dark-theme board value per ink name, the model render keeps its fixed light values. Adds `perfect-freehand` |
| `modules/voice` | none | **Port adapted:** pure parts to `lib/voice/` as is (capture, audio clock, phrase detector, signal state, PCM, realtime events and socket, transcriber, wake lock, with their 18 unit tests); `speech-token` and `availability` send the bearer token; UI to `components/voice/` on target tokens; `public/worklets/pcm-capture.js` as is |
| `modules/live` | `components/owl/Owl` | **Port adapted:** `policy`, `impasse`, `presence`, `observe`, `live-session` to `lib/live/` as is; chip, card and remark to `components/live/` on target tokens; `owl.tsx` dropped for the target's `Owl` |
| `modules/composer` | `components/chat/Composer` (shared with Apollo) | **Drop the composer itself** (`composer`, `plain-composer`, `steps-composer`, `live-composer`, `control-row`, `question-field`, `attachment-tray`, `welcome`, `smooth-height`, the tier split). **Port adapted** into one `components/hoot/HootComposer` that wraps the target `Composer`: `use-sketch`, `use-speech`, `use-work`, `sketch-button`, `sketch-tile`, `sketch-board`, `load-board`, `board-speech`, notices |
| `modules/chat` | `app/page.tsx`, `components/chat/{Transcript,Turn}`, `MathMarkdown`, `HootThinking`, `SourceNotes` | **Drop** message list, message, answer, reply, thinking, citation chip, math, chat id, saved chat, report, turns, scroll. **Port adapted** to `components/hoot/`: `reading-card` (+ line, correction) on `ui/Disclosure` and `MathMarkdown`, `sent-sketch` and `spoken-duration` as `SentWork`, `failures` and `use-parked-drafts` for work turns only |
| `modules/api-client` | `lib/sse.ts`, the fetches in `app/page.tsx` | **Drop.** The page's SSE loop gains the `interpretation` branch |
| `modules/question-log` (browser writes to Supabase with the public key) | backend chat persistence | **Drop.** Forbidden by `shared-architecture/security.md` (no PostgREST data path) |
| `modules/class-picker` | rail, Courses view | **Drop** |
| `app/harness/*`, `HOOT_HARNESS` page extensions | `scripts/dev/mock/` (mock backend with sign-in, control plane, magic words) | **Drop.** States are reached on the real chat home against the mock backend |
| `e2e/` (55 specs, support, fixtures) | none (no browser tests exist) | **Port adapted** to `tests/e2e/` (excluded from doc ownership by `tests/**`): sign in through the mock, `/api/*` answered by the mock instead of `page.route`, provider socket still replaced with `page.routeWebSocket`. Not ported: baseline, hardening, class-picker, header, design specs (they test the old page), every tier-matrix spec |
| `scripts/check-module-docs.mjs`, `check-bundle.mjs`, `check-pending.mjs`, `knip`, `jscpd` | `scripts/docs/check_owns_coverage.py` | **Drop.** The target's docs lint is the docs gate |
| `next.config.ts` (`Permissions-Policy: microphone=(self)`) | empty config | **Port** the header only |
| `vitest.config.ts`, `playwright.config.ts`, `scripts/e2e.mjs`, `review-shots.mjs` | none | **Port adapted:** vitest for colocated `*.test.ts` (Node environment); Playwright with `webServer` = mock backend + built app; review capture as a Playwright project |

### 1.2 Backend (`/home/user/AI-TA/backend`, `/home/user/AI-TA/tests`)

New code goes in one new top-level package `inputs/` (`inputs/work/`, `inputs/speech/`,
`inputs/live/`, `inputs/limiter.py`), documented by a new domain `docs/architecture/inputs/`.

| Source | Target equivalent | Decision |
|---|---|---|
| `providers/models.py` (`chat_params`, env model defaults, new default ids) | `config/models.py` pins | **Drop.** `MAIN_MODEL` is not changed |
| `providers/structured.py` (`read_structured`) | `apollo/agent/structured_llm.call_structured`, "the one way new code calls a chat model" | **Drop** in favour of `call_structured`, which gains one optional argument for image parts. Two rows are added to `STAGE_CALLS`: `work_reader` and `live_observer` (model and effort from the existing ceiling); the exact-set assertion in `apollo/stages/tests/test_model_pins.py` is extended with both names and stays an equality |
| `work/schema.py`, `work/limits.py` | none | **Port adapted** to `inputs/work/`: `Context` and `context` removed |
| `work/fuse.py` | none | **Port as is** |
| `work/read.py`, `work/reading.py` | none | **Port adapted:** the call goes through `call_structured(purpose="work_reader")` in a thread |
| `work/prompts.py`, `work/context.py` | `ai/prompts/tutor.py`, the `system_prompt_override` lane of `ai/main_ai.py` | **Port adapted:** the reading prompt as is. The work-tutor prompt is passed as `system_prompt_override` over the target's payload, so two source sentences are deleted (`Return a JSON object with one key, "steps"`, which would stop `not_relevant` coming back, and "respond to the work without citations") and the tutor prompt's scope rule plus the instruction to set `not_relevant` are added. The source's own user payload is dropped |
| `speech/routes.py`, `speech/secret.py`, `speech/limits.py` | none | **Port adapted:** `resolve_auth_context` and the course-membership check replace proxy key and session; handlers are sync `def` because that auth does a blocking `requests.get` (15 s timeout); limits are per user; the key is `OPENAI_SPEECH_API_KEY`, else `OPENAI_API_KEY`, for both `available` and minting; the safety identifier is the SHA-256 of the user id; the secret is minted with `httpx` (the test suite replaces the `openai` module with a stub) |
| `live/*` | none | **Port adapted:** auth, membership and limits as for speech, run through `asyncio.to_thread` before the body is read (the handler is async); `LIVE_ENABLED` and its 404 removed; the call goes through `call_structured(purpose="live_observer")`; the 4,000,000-byte cap is counted while reading the body in the handler |
| `security/proxy_auth.py` | `auth.resolve_auth_context` | **Drop** |
| `security/limiter.py` | none (the target has no rate limiting) | **Port as is** to `inputs/limiter.py`, used by speech and Live only |
| `security/failure_log.py` | `error_label`, `error_frames` in `structured_llm`, already used by `/ask/stream` | **Drop** |
| `security/validation.py` (422 without `input`) | none; FastAPI's default echoes the rejected input, which can be a whole sketch | **Port adapted:** applied to `/ask/stream`, `/speech/token` and `/live/observe` only; every other route keeps FastAPI's default body |
| body limit on `/ask/stream` | none; photo turns of up to 6 x 5 MB are accepted today | **Drop** for `/ask/stream`. `work` is bounded by its own limits |
| `sse.py` | `_sse_event` in `server.py` | **Drop** |
| `server.py` edits | the target's `post_ask_stream` (auth, membership, chat memory, router, token streaming) | **Redo** against the target handler (section 2.2). Not ported: `context`, `to_thread` moves of existing calls, ping |
| `ai/main_ai.py` edits (`work=WorkContext`, skipped `not_relevant`, skipped marker pass, deleted debug writers) | `system_prompt_override` lane; the `hint` parameter | **Redo:** `solve_with_bundle_stream` gains keyword-only `system_prompt_override` and `images`; the full question, memory, timeline and reading travel in the existing `hint`. Nothing is skipped or deleted |
| `ai/vision.py`, `workspaces/db.py`, `ai/prompts` deletions | target code | **Drop** (changes to existing photo and typed behaviour) |
| `database/migrations/009_question_work.sql` (public schema, anon insert) | `supabase/migrations/` active chain, `app` schema, forced RLS | **Drop and rewrite** as `app.chat_message_work` (section 2.3) |
| `scripts/check_models.py` + its test | `scripts/` live harnesses | **Port adapted** as `scripts/check_input_models.py`: one live call per new call shape, run by the owner with keys |
| `tests/{work,speech,live,security,ask,contract,fakes}` | `tests/` with the shared conftest | **Port adapted** to `tests/inputs/`; DB paths use the Testcontainers fixtures and the `integration` marker |
| `tests/e2e_server/app.py` | none | **Port adapted** in the last backend package, only if a local Postgres with pgvector exists (PB1); otherwise not written |

## 2. What the target already solves, and how storage attaches

### 2.1 Solved in the target

| The source plan treated as missing | In the target |
|---|---|
| Student login, per-student ownership | Supabase GoTrue session in the browser; every backend route resolves identity from the bearer token; `/ask` requires course membership, and so do the two new endpoints that spend the provider key. The source's release blocker "student authentication" is met |
| Browser writing questions with the public key | Gone. All data access is through FastAPI; `anon` has no privileges on `app` |
| Chat persistence, follow-up context | `app.learning_activities` (modality `chat`) and `app.chat_messages`, written by `/ask/stream` itself; rolling memory is prefixed to the question server-side |
| Deletion | A student deletes a chat (`DELETE /chats/{chat_id}`); messages go by cascade, and the new work rows go with them. Deleting the auth user cascades through `learning_activities` |
| Retention period, expiry, purge | **Not solved in the target either.** Chats, and now drawings and transcripts, stay until the student deletes the chat. Owner question 8 |
| Consent record | **Not solved.** The voice notice stays a version check in the browser (`voice-2`). Identity now exists, so a record is possible later; it is not in this port |
| Model configuration | `config/models.py` code pins and `call_structured` per-purpose table with ceiling and prices |
| Rate limiting | **Not solved.** The source limiter is ported for the two new endpoints. It is in-process and the `Procfile` runs 4 workers, so a per-user limit of N is between N and 4N in effect. The provider project's spending limit is the real cap (speech-only if `OPENAI_SPEECH_API_KEY` is a separate project) |
| Log hygiene | `hide_parameters=True` on both engines; `/ask` failures log class, kind and frames only. New code logs the same way and never logs question, transcript, ink, data URLs or provider payloads |
| Local preview and test doubles | Mock backend with sign-in; backend conftest with an `openai` stub and Testcontainers |

Known leftovers the port does not change: `_write_miniresponses` overwrites one debug file with the
latest solver question, and photo attachments of typed turns are written to `runtime/uploads`.
Sketches, and the photos of a work turn, are decoded in memory only.

### 2.2 The work turn in the target's `/ask/stream`

Order for a request with `work` (a request without it runs today's code path untouched, guarded
by the existing tests plus one byte-level test of the solver prompt):

1. Validate `work` before the stream (422). The empty-input guard also accepts `work`.
2. `status understanding`. The reading is `confirmed_reading` if given, else one `work_reader`
   call with the sketch, the photos as sent, the fused timeline and the ink colour names. A work
   turn skips `_save_attachments`, `vision_transcribe` and keyword extraction from photos: the
   reader and the solver see the images themselves, and the stored user text is the student's own.
   Failure or `readable: false` ends the turn with `error sketch_unreadable`; **nothing has been
   stored yet**, so the UI can put the draft back.
3. Store the turn with a work-only function (`inputs/work/turn.py`) that returns
   `(memory_context, saved)`: it loads memory as today, appends the user turn (content is the
   question text, or `[sketched question]` when empty), flushes to get the message id
   (`append_turn` only adds), and inserts the work row inside a savepoint. If the insert fails the
   savepoint is rolled back, the turn commits, and `saved` is false.
   `_load_memory_and_append_user_turn` keeps its signature and string return (three test files
   stub it as `lambda **kwargs: ""`).
4. Emit `interpretation`.
5. Retrieval, router and scoring run as today on a short query: the first 300 characters of the
   question plus the reading's topics.
6. `solve_with_bundle_stream(..., hint=<labelled data>, system_prompt_override=<work tutor prompt>,
   images=[sketch, photos])`. The payload's `Question:` line is the retrieval query, and on
   staging memory reaches the solver only inside that query, so the existing `hint` parameter
   (appended to the target's payload, which keeps `not_relevant`) carries, labelled: the full
   question, `memory_context`, the fused timeline and the reading. Tokens stream as today. If the
   stream ends with no solution the turn fails as `pipeline_failed`; the blocking
   `solve_with_bundle` fallback stays for typed turns only, since it would answer without the work.
7. `format_answer`, citations, assistant turn, router outcome: unchanged.
8. Any failure after step 3 sends `error pipeline_failed` with its fixed `[error] ` string and
   stores that same string as the assistant turn. The exception is logged by class, kind and
   frames, as today; its text reaches neither the student nor the chat.
9. A typed follow-up keeps `tutor_prompt()` and today's payload. When the previous user turn of
   the chat has a work row, that row's reading is appended to `memory_context` and nothing else
   changes. The lookup lives inside `_load_memory_and_append_user_turn_async`, in its session, so
   the tests that stub the helper are untouched; a chat with no work row builds a byte-identical
   prompt.

### 2.3 Storage

New table in the active chain, `supabase/migrations/20261226120000_chat_message_work.sql`
(additive, re-runnable, preconditions block, `lock_timeout`, in the style of
`20261223120000_apollo_stages.sql`). No twin in the frozen `database/migrations/` chain.

```sql
CREATE TABLE IF NOT EXISTS app.chat_message_work (
    message_id bigint PRIMARY KEY REFERENCES app.chat_messages(id) ON DELETE CASCADE,
    course_id bigint NOT NULL REFERENCES app.courses(id) ON DELETE CASCADE,
    learning_activity_id bigint NOT NULL REFERENCES app.learning_activities(id) ON DELETE CASCADE,
    speech jsonb NOT NULL DEFAULT '[]'::jsonb,   -- segments: id, t0, t1, text as sent
    ink jsonb NOT NULL DEFAULT '[]'::jsonb,      -- timeline items of 0.1, erased ones included
    sketch_png bytea,                            -- the model render; null for speech only
    sketch_width integer,
    sketch_height integer,
    reading jsonb NOT NULL,                      -- summary, lines, diagram, conflicts
    created_at timestamptz NOT NULL DEFAULT now()
    -- checks: speech and ink are arrays, reading is an object, the three sketch columns are
    -- all null or all set, octet_length(sketch_png) <= 1500000, ink is empty without a sketch
);
```

- A side table, not columns on `app.chat_messages`: memory and chat reads select whole
  `ChatMessage` rows on every turn and must not drag a megabyte of image with them.
- The image is `bytea` in the row, not a Storage object: it is deleted by the same cascade as the
  chat, with no second system to clean. Owner question 3.
- Indexes lead every foreign-key column (`course_id`, `learning_activity_id`; the DB-17 rule).
- `ENABLE` and `FORCE ROW LEVEL SECURITY`. Two policies `TO authenticated` (select, insert). They
  do **not** copy the `chat_messages` policies: there `parent.course_id = course_id` binds both
  names to the parent (the tautology recorded in the DB-08d file), and here the primary key is
  another table's id, so without a tie to the caller's own message a student could claim a
  classmate's `message_id` (the case `stage_attempts__owner_insert` guards). Both policies are one
  `EXISTS` over `app.chat_messages AS m JOIN app.learning_activities AS a ON a.id =
  m.learning_activity_id` requiring `m.id = chat_message_work.message_id`,
  `m.learning_activity_id = chat_message_work.learning_activity_id`,
  `m.course_id = chat_message_work.course_id`, `m.role = 'user'`, `a.modality = 'chat'`,
  `a.user_id = (SELECT auth.uid())`, plus the uncorrelated membership subquery on
  `chat_message_work.course_id`. Every column is qualified. No UPDATE or DELETE policy: rows are
  immutable and leave by cascade.
- Grants: `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, then `GRANT SELECT, INSERT` to
  `app_runtime`. A postconditions block as in the stages file asserts forced RLS, both policies
  present and free of `has_course_role`, and no over-grant. Teachers get no access (owner
  question 4).
- `/ask` and `/chats` use `get_async_session`, which is not RLS-enforced, so every query in
  `inputs/work/store.py` filters by owner and course itself; the policies are the backstop.
- ORM: `ChatMessageWork` in `database/models.py`, with `sketch_png` mapped as a deferred column so
  loading a chat never reads an image; only the sketch endpoint loads it. Writes go through
  `store.save_work`; reads through `store.work_for_chat` and `store.latest_reading`.
- Both reads run in a savepoint. On undefined table (SQLSTATE 42P01) only, they log the error
  class and return "no work"; any other error propagates. `GET /chats/{id}` and typed follow-ups
  therefore keep working on a database that does not have the table yet.
- Gotcha recorded in the leaf: `POST /chats/{chat_id}` (`save_chat`) deletes and re-appends every
  message, which cascades the work rows away. No current page calls it.
- Remote application is a human step (`shared-architecture/supabase.md`). The migration is
  additive and is applied **before** the backend merges (section 5). On a database without it,
  work turns are still answered and the student is told the drawing and transcript were not saved.

What is stored where:

| Data | Where |
|---|---|
| Question text as sent (typed and dictated words as edited) | `app.chat_messages.content` (today's column) |
| Photo attachments | name and mime only, as today |
| Timed segments, ink timeline, sketch image, reading | `app.chat_message_work` |
| Board strokes, deleted phrases, partial transcripts, Live observations, audio | nowhere |
| Draft before Send | this tab's `sessionStorage`, never audio |

## 3. Where things mount in the chat home

`app/page.tsx` keeps state and handlers (`hoot/chat-home-page.md`). It swaps `<Composer>` for
`<HootComposer>` in the `HootShell` `dock`, passes the same props, and its `send` takes
`(text, work?)`.

| Piece | Mount point |
|---|---|
| **Sketch** and **Talk** controls | `Composer` `extraActions`, in `.composer__actions` after Symbols and Image and before the spacer and Send. `.composer__toggle` buttons with `.composer__toggle-label` "Sketch" and "Talk" (icon only below 680 px, like their neighbours). Talk is rendered only after `/api/speech/status` answered `true` |
| **Voice bar** and two-line caption | `Composer` `header` slot (the line inside the top of the frame), mounted only while a voice session exists. On the board the same bar sits in the board's floating slot |
| **Sketch tile** (96x72, Edit, remove, "Draft, not attached") | new additive `Composer` prop `trayLead`, rendered first inside `.composer__thumbs`; the tray's open rule also counts it |
| **Board** | `BoardDialog`, a native modal `<dialog>` rendered by `HootComposer`, loaded with `next/dynamic` (`ssr: false`) on first open. Full visible viewport on a coarse pointer or under 1024 px; a window inset 24 px otherwise. Not inside the dock |
| **Reading card** ("What Hoot read") | inside the Hoot `Turn` in `app/page.tsx`, above the wait body and the `MathMarkdown kind="model"` answer; shown as soon as `interpretation` arrives; a `ui/Disclosure`, open when a line is low confidence or a conflict exists |
| **Sent sketch and spoken duration** | inside the student `Turn`, above the text, beside the existing `turn__images`. After a reload the image cannot be an `<img src>` to the endpoint (it needs the bearer header, and the session lives in localStorage): it is fetched with `authHeaders`, read as a blob and shown through `useObjectUrl`, revoked on unmount |
| **Live presence chip** | in the voice bar and in the board's top bar |
| **Hoot's Live card** | on the board: a 36% column at 1024 px and wider, a collapsible card with the voice bar below that. In the composer (speech without a board): under the voice bar in `header` |
| **Stage word** | `HOOT_STAGE_WORDS` gains `understanding` -> "Reading your work" |
| **Empty state** | under the existing lead, two `.link--ui` actions: "Sketch it", and "Talk it through" when speech is available. The heading, lead and placeholder stay |

Additive changes to the shared `Composer` (Apollo's three call sites pass none of them and render
as today): props `trayLead?`, `sendable?` (Send is enabled with an empty text field when a sketch
or speech is attached), `onDraftChange?(next, prev)`; handle methods `read()` (text and selection)
and `replace(text, selection?)`, which dictation uses to insert a final phrase at the captured
position without moving the caret. The tray's "PNG/JPG up to ~5MB each • max 6 images" line is
rendered only when photos are pending or a file is being dragged, so a tray opened by a sketch
alone shows no photo help.

Leaving the chat view: `dock` is `undefined` when `view !== 'chat'`, so opening Courses or Chats
unmounts `HootComposer`. On unmount it stops the microphone, closes the voice session and flushes
the work draft. The page passes `Composer` a `draftStore` (Hoot passes none today), so the text
and the phrase ranges that point into it come back together.

Sketch-only turns: the server stores `[sketched question]`. When a loaded user turn has `work`,
the page hides that placeholder, and `generateReport` prints "Sketch (no typed text)" for it in
"Prompts Submitted" and in the turn log instead of an empty prompt.

Failure of a work turn: when nothing was stored (`sketch_unreadable`, or a 4xx or 5xx before the
stream) the optimistic rows are removed and the text, sketch and segments return to the composer
with "Message not sent. Your sketch and explanation are still here."; if the student has started
another draft, the failed turn stays as a card with "Edit" and "Send again" (C-6). A stream that
ends with neither `interpretation` nor an `error` event (S-5) may have lost the connection after
the turn was committed, so the page first reloads `GET /api/chats/{id}`: if the turn is there it
is shown as sent, and only otherwise is the draft restored. After `interpretation`, a failure
behaves as on staging (the `[error] ` text shows as an error in the Hoot turn) and the sent card
keeps "Continue sketch".

**Apollo's composers are out.** `ApolloChat`, `ApolloTutorChat` and `ApolloExamView` use the same
`Composer` but different transports, grading and persistence. Owner question 1.

## 4. Work packages

Two serial tracks, run in parallel with each other. Every package: read the owner docs first,
commit small conventional commits, update the owning leaves and bump `last_verified` in the same
commit as the code, and report every command with its real result. No package edits
`/home/user/AI-TA`. Docker is not available in the build environment, so Testcontainers tests and
the Supabase reset are reported as **not run locally**; CI runs them, and PB1 attempts a rehearsal
on the PostgreSQL 16 installed here. WebKit is not installed, so it gets no Playwright project and
no CI job; Safari is in the not-covered list of section 5.

### 4.1 Backend track

Setup once: `python3.11 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-test.txt`
(CI runs 3.11; plain `python` here is 3.13. Existing requirement files only; no new package).

Acceptance commands for every backend package (changed files only for ruff and mypy, as CI does):

```bash
ruff check <added and changed .py> && ruff format --check <added .py>
mypy --config-file mypy.ini <added .py outside tests/ and database/migrations/>
pytest -m "not integration" -n 2 -q tests/inputs <other touched test dirs>
pytest -m "not integration" -n 2 -q                      # full fast suite, once per package
python scripts/docs/check_owns_coverage.py --check-size
python scripts/docs/check_owns_coverage.py --check-last-verified --last-verified-required --base origin/staging
python scripts/docs/check_owns_coverage.py --emit-index  # when owns changed; commit docs/index.json
```

**PB1. Schema, limits and storage.**
Goal: the request shape, its limits, the table and the only code that touches it.
Files: `inputs/__init__.py`, `inputs/work/{__init__,schema,limits,store}.py`,
`supabase/migrations/20261226120000_chat_message_work.sql`, `database/models.py`
(`ChatMessageWork`, deferred `sketch_png`), `chats/service.py` (`serialize_chat_session` adds
`work`), `chats/routes.py` (sketch endpoint), `tests/inputs/fixtures/contract/*`,
`tests/inputs/test_schema.py`, `test_limits.py`, `test_contract_fixtures.py`,
`tests/database/test_chat_message_work_migration.py`, `test_chat_message_work_store_postgres.py`
(owner isolation; cascade on chat delete; as `app_runtime`: own row accepted, a classmate's
`message_id` refused, a mismatched course or activity refused; 404 for another user's sketch;
chat load does not select `sketch_png`; with the table dropped, a typed chat still loads and
`latest_reading` returns none).
Port from: `backend/work/{schema,limits}.py`, `tests/work/test_limits.py`,
`tests/contract/test_fixtures.py`, `tests/support/contract.py`, `contracts/fixtures/`.
Extra acceptance: `node scripts/db/check-migration-drift.mjs`; `node scripts/db/reset-local.mjs`
(needs Docker: not run locally). Local rehearsal, one attempt: `apt-get install -y
postgresql-16-pgvector` (on 2026-12-26 apt could not locate the package, and the server headers to
build it are absent). If it installs: start the cluster, apply the pinned chain plus the new
migration twice in a scratch database, and exercise both policies as `app_runtime`. If not: report
the rehearsal as not run. `tests/conftest.py` is not altered either way.
Docs: new `inputs/_index.md`, `inputs/work-schema.md`, `inputs/work-store.md` (every
`inputs/**/__init__.py`, here and in later packages, is listed in the `owns` of the leaf for its
package, or the ownership check fails); `database/models.md`; `database/supabase-migrations.md`
(owns + twelfth entry); `database/_index.md`, `shared-architecture/supabase.md` and `security.md`
where they state table and policy totals; `chats/service.md`, `chats/routes.md`; `_overview.md`,
`shared-architecture/README.md` and `CLAUDE.md` domain lists.

**PB2. Understanding a work turn.**
Goal: timeline fusion, the reading call and the prompts, with no HTTP.
Files: `inputs/work/{fuse,reading,read,prompts,context}.py`, `apollo/agent/structured_llm.py`
(optional image parts), `config/models.py` (`work_reader`, `live_observer` rows),
`apollo/stages/tests/test_model_pins.py` (`test_stage_calls_within_ceiling` asserts an exact set
of eight names: add the two, keep the equality), `scripts/check_input_models.py`, tests
`tests/inputs/test_fuse.py`, `test_reading.py`, `test_read.py`, `test_prompts.py` (the tutor
prompt has the scope rule and the `not_relevant` instruction, and has neither the "one key" nor
the "without citations" sentence), `test_check_input_models.py`.
Port from: `backend/work/{fuse,read,reading,prompts,context}.py`, `backend/providers/structured.py`
(image part shape only), `scripts/check_models.py`, `tests/work/test_fuse.py`,
`tests/providers/test_structured.py`, `test_check_models.py`, `tests/fakes/providers.py`.
Docs: `inputs/work-fuse.md`, `inputs/work-reading.md`, `inputs/work-prompts.md`;
`apollo/stages/structured-llm.md`; `platform/config-model-pins.md`; `platform/ops-eval-scripts.md`.

**PB3. The work turn in `/ask/stream`.**
Goal: section 2.2, end to end, with typed and photo turns unchanged.
Files: `server.py` (`AskStreamRequest`, guard, the work branch, the reading lookup in
`_load_memory_and_append_user_turn_async`, scoped 422 handler), `inputs/work/turn.py` (step 3),
`ai/main_ai.py` (`solve_with_bundle_stream` keyword arguments), `inputs/validation.py`,
`tests/inputs/test_ask_stream_work.py` (reading before storage; `saved` true and false;
`sketch_unreadable` stores nothing; confirmed reading makes no call; a second work turn's solver
payload contains the earlier conversation and the full question; photos of a work turn are not
written to disk or transcribed; no solution raises `pipeline_failed` with no blocking solve; the
`pipeline_failed` text sent and the assistant turn stored are the same fixed `[error] ` string
with no exception text; a typed follow-up gets the stored reading and still answers when the
table is absent; `not_relevant` still short-circuits; markers still generated; no marker text in
logs or 422 bodies), `tests/inputs/test_ask_stream_unchanged.py` (typed and photo requests, and a
typed follow-up in a chat with no work row, build the same solver prompt as on `origin/staging`;
`POST /ask` is unchanged).
Port from: the `server.py` and `main_ai.py` diffs of the source (as a guide only),
`backend/security/validation.py`, `tests/ask/test_stream_work.py`, `test_stream_baseline.py`,
`tests/security/{test_validation,test_no_audio}.py`, `tests/fakes/pipeline.py`.
Extra acceptance: `pytest -q tests/functions-tests tests/test_full_pipeline.py tests/test_retrieval.py`
(the retrieval suite, required before touching the QA path).
Docs: `platform/http-server.md`, `rag-pipeline/main-ai.md`, `rag-pipeline/_index.md` (the work
branch in the pipeline sequence), `shared-architecture/data-flow.md`, `inputs/_index.md`,
`inputs/validation.md`, `inputs/work-turn.md`.

**PB4. Speech.**
Goal: status and token endpoints and the limiter.
Files: `inputs/limiter.py`, `inputs/speech/{__init__,routes,secret,limits}.py`, `server.py` (mount,
explicit; it hands its `_require_course_membership` to the router factory, so `inputs` never
imports `server`), `.env.example` (`OPENAI_SPEECH_API_KEY`, optional), `tests/inputs/test_limiter.py`,
`test_speech_routes.py` (401, 403 without the notice, 403 for a non-member, 429, 503 with neither
key, available and minting on the main key alone, no-store, per-user limit, handlers are not
coroutines), `test_speech_secret.py` (the session configuration sent is exactly the allow-list of
P-2; the key and token never logged).
Port from: `backend/speech/*`, `backend/security/limiter.py`, `tests/speech/*`,
`tests/security/test_limiter.py`.
Docs: `inputs/limiter.md`, `inputs/speech.md`, `platform/http-server.md` (route table and the
"Router mounts" line), `platform/_index.md` ("mounts three routers it does NOT own"),
`shared-architecture/security.md` (the browser opens a socket to `api.openai.com` with a
short-lived token), `inputs/_index.md`.

**PB5. Live.**
Goal: `POST /live/observe`.
Files: `inputs/live/{__init__,routes,schema,observe,prompts,limits}.py`, `server.py` (mount, same
factory argument), `tests/inputs/test_live_observe.py` (quiet, acknowledge, hint only when asked or
impasse, unknown target becomes null, 401, 403 for a non-member, 413, 429, auth and membership run
off the event loop, no course facts instruction in the prompt).
Port from: `backend/live/*`, `tests/live/test_observe.py`.
Docs: `inputs/live-routes.md`, `inputs/live-observe.md`, `platform/http-server.md` (route table and
"Router mounts"), `platform/_index.md`, `inputs/_index.md`.

**PB6. Pull-request readiness.**
Goal: a branch that passes CI, and the full-stack double where a database exists for it.
Files: `docs/_archive/runs/2026-12-26-input-modes-backend.md` (what ran, what did not, what the
owner must do: apply the migration before merging, optionally set `OPENAI_SPEECH_API_KEY`, run
`scripts/check_input_models.py`). Only if PB1's local Postgres rehearsal ran:
`tests/e2e_server/{__init__,app}.py`, the real app on that scratch database with identity, the
pipeline and model calls scripted by patching as the existing `/ask` tests do. SQLite cannot stand
in (`ChatMessage` maps bare `JSONB` and `ARRAY(Text)`, and retrieval needs pgvector); without the
local Postgres the double is not written and full stack is reported as not run.
Acceptance: every command above on the whole branch; `diff -r tests/inputs/fixtures/contract
/home/user/ai-ta-student-ui/tests/fixtures/contract`; `git push -u origin claude/adoring-fermat-bkapm9`.
Docs: `inputs/_index.md` final pass; `shared-architecture/conventions.md` (the "No test runner is
configured in either UI yet" line, now false for the student UI); `platform/ci-workflows.md` only
if a workflow file changed (none is planned).

### 4.2 UI track

Setup once: `npm ci` after PU1 changes the lockfile. Backend contract fixtures are test data in
`tests/fixtures/contract/`; no package imports or runs backend code before PU6.

Acceptance commands for every UI package:

```bash
npm run lint
npm run typecheck          # added in PU1: tsc --noEmit
npm test                   # added in PU1: vitest run
node --test scripts/dev/tests/*.test.mjs   # the bare directory form is MODULE_NOT_FOUND on Node 22
python3 scripts/docs/check_owns_coverage.py --check-size
python3 scripts/docs/check_owns_coverage.py --check-last-verified --last-verified-required --base origin/staging
npm run build              # needs network for next/font; if it cannot fetch, report it as not run
npm run e2e                # added in PU1: Playwright, Chromium, built app + mock backend
```

Review surface: every package that changes what a student sees adds states to
`tests/e2e/review/capture.spec.ts`, which writes PNGs to `test-results/review/<surface>/` at
1440x900, 820x1180 and 390x844, in light and dark theme. The UI verifier judges those files.

**PU1. Tooling, contract, timeline, mock.**
Goal: everything later packages stand on; nothing visible changes.
Files: `package.json` and lockfile (`zod`, `perfect-freehand`; dev `vitest`,
`@playwright/test` 1.63.0, `@axe-core/playwright`, `@types/node` ^22; scripts `typecheck`, `test`,
`e2e`), `vitest.config.ts`, `playwright.config.ts` (Chromium only; `webServer` builds with
`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8787` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key`
and starts with `AI_TA_API_BASE_URL=http://127.0.0.1:8787`, the values of
`scripts/dev/mock/README.md`; without the two public ones the app renders "Hoot isn't fully set up
yet" and every spec fails), `.github/workflows/ci.yml` (Node 22; jobs `unit` and `e2e` added to
`ci-passed.needs`, `e2e` with the same three variables), `lib/inputs/contract/*`,
`lib/inputs/timeline/*`, `tests/fixtures/contract/*`, `scripts/dev/mock/routes/inputs.mjs`,
`scripts/dev/mock/fixtures/inputs.mjs`, `routes/hoot.mjs` (work turn with `interpretation`; magic
words `/unreadable`, `/noreading`, `/unsaved`, `/dropped` (turn stored, stream cut before
`interpretation`); chats with work; sketch image), control plane `set?speech=on|off|503|429`,
`verify.mjs`, `tests/e2e/support/{signIn,mock}.ts`, `tests/e2e/typed-turn.spec.ts` (a typed
question still streams an answer: the guard for existing behaviour).
Port from: `modules/contract`, `modules/timeline`, `contracts/fixtures`, `vitest.config.ts`,
`playwright.config.ts`, `e2e/support/{servers,api}.ts`.
Docs: `shell/build-config.md` (owns the two new config files, scripts, CI jobs, Node 22, the
corrected `node --test` command, "No UI test runner" removed), `shell/_index.md` (owned-files
row), `CLAUDE.md` (doc-tree list, the `node --test` line and its "the only automated tests"), new
`inputs/_index.md`, `inputs/contract.md`, `inputs/timeline.md`, `_overview.md`,
`scripts/dev/mock/README.md`, `docs/index.json`. The source SPEC is not copied in: durable facts
go into the leaves, which cite criterion ids.

**PU2. Whiteboard.**
Goal: Sketch opens the board; Done puts a tile in the composer; nothing is sent yet.
Files: `lib/whiteboard/*`, `components/whiteboard/*` (`BoardDialog`, canvas, tool strip, variants,
style popover, top bar, More menu, shortcuts sheet, selection overlay and bar, text editor, pencil
and zoom chips), `lib/inputs/dom/*`, `lib/inputs/draft/{clock,draftStore,useWorkDraft}.ts` (sketch
half), `components/hoot/{HootComposer,SketchButton,SketchTile}.tsx`, `components/chat/Composer.tsx`
(`trayLead`, `sendable`, photo help line only with photos or a drag), `app/page.tsx` (swap in
`HootComposer`, pass `draftStore`), `app/styles/whiteboard.css`,
`app/globals.css`, `tests/e2e/whiteboard-*.spec.ts`, `tests/e2e/composer-sketch.spec.ts`,
`tests/e2e/support/{pointer,whiteboard}.ts`.
Port from: `modules/whiteboard`, `modules/design` (the five helpers), `modules/composer`
(`use-sketch`, `sketch-*`, `load-board`, `use-draft-picture`), `modules/draft/draft-store`,
`e2e/whiteboard-*.spec.ts`, `composer-sketch`, `composer-thumbnail`, `composer-board-fit`,
`touch-focus`.
Criteria: W-1 to W-26, W-29 to W-35, F-3, A-3, A-4, C-10 (sketch).
Review surface: `board` (empty, 40 shapes, selection, colour popover, More menu, shortcuts, text
editing, pencil chip; fine and coarse pointer) and `composer` (tile attached, tile draft, tile with
edits not attached).
Docs: `inputs/whiteboard-engine.md`, `whiteboard-tools.md`, `whiteboard-input.md`,
`whiteboard-chrome.md`, `whiteboard-render.md`, `inputs/draft.md`, `inputs/dom-helpers.md`,
`hoot/input-composer.md`; `shared-ui/chat-kit.md`; `hoot/chat-home-page.md`;
`shell/layout-and-design-system.md` (stylesheet table).

**PU3. Sending work: reading card, sent card, failure, reload.**
Goal: a sketch turn goes out, Hoot's reading shows, the turn survives failure and reload.
Files: `lib/inputs/draft/{toRequest,fromTurn}.ts`, `components/hoot/{ReadingCard,ReadingLine,
SentWork,FailedWorkCard}.tsx`, `lib/inputs/{failures,parkedDrafts,spokenDuration}.ts`,
`app/page.tsx` (`send(text, work)`, `interpretation` branch, S-5 with the chat reload before any
restore, work on loaded chats, the `[sketched question]` placeholder hidden, the report label for
sketch-only turns, the `understanding` stage word, empty-state action, draft cleared on sign-out),
`components/hoot/HootThinking.tsx`, `app/api/chats/[chat_id]/turns/[turn_id]/sketch/route.ts`
(fetched with `authHeaders` into a blob and shown through `useObjectUrl`),
`app/styles/inputs.css`, `tests/e2e/steps-*.spec.ts`, `reading.spec.ts`, `retry.spec.ts` (a
`pipeline_failed` turn renders as an error live and after reload; a dropped stream whose turn was
stored shows it as sent, with no resend), `chat-reload.spec.ts` (the stored sketch image renders;
a sketch-only turn shows no placeholder text), `report.spec.ts` (the sketch-only label).
Port from: `modules/draft/{to-request,from-turn}`, `modules/chat/{reading-card,reading-line,
reading-text,use-correction,sent-sketch,sent-turn,spoken-duration,failures,use-parked-drafts}`,
`e2e/steps*.spec.ts`, `reading.spec.ts`, `retry.spec.ts`, `e2e/support/{steps,work}.ts`.
Criteria: C-6 (work turns), C-8, S-1 to S-5, S-8, TL-5, B-4 (sketch part), E-2 for work turns,
P-6 (request body holds what section 2.3 says and nothing else).
Review surface: `turn` (sent sketch card, reading collapsed, reading with a low-confidence line and
a conflict, line being corrected, "not saved" note, failed card, draft restored) and `empty`.
Docs: `hoot/chat-home-page.md`, `hoot/chat-shell.md`, `hoot/qa-proxies.md` (ninth route, and the
proxy count in `hoot/_index.md`), `hoot/work-turn.md`, `inputs/draft.md`.

**PU4. Voice.**
Goal: Talk dictates into the composer and on the board; speech rides the same turn and timeline.
Files: `lib/voice/*`, `components/voice/*` (mic button and menu, voice bar, level meter, caption,
notice sheet), `public/worklets/pcm-capture.js`, `lib/inputs/draft/{phraseRanges,insertPhrase,
dictation}.ts`, `components/chat/Composer.tsx` (`onDraftChange`, `read`, `replace`),
`components/hoot/HootComposer.tsx` (Talk, voice bar in `header`, board floating slot),
`app/api/speech/{status,token}/route.ts`, `next.config.ts` (Permissions-Policy),
`app/styles/voice.css`, `tests/e2e/voice-*.spec.ts`, `composer-speech.spec.ts`,
`composer-together.spec.ts`, `realtime.spec.ts`, `tests/e2e/support/{realtime,voice}.ts`,
`tests/e2e/fixtures/*.wav`. `HootComposer` stops the microphone and flushes the draft on unmount;
`composer-speech.spec.ts` covers record, open Courses, return (no live microphone, text and
phrases restored together).
Port from: `modules/voice`, `modules/draft` (phrase files), `modules/composer/{use-speech,
board-speech}`, `e2e/voice-*.spec.ts`, `composer-speech`, `composer-together`, `realtime`,
`e2e/support/{realtime,voice,make-wav}`, `e2e/fixtures/*.wav`.
Criteria: V-1 to V-23 (V-18 device part excluded), B-1 to B-5, TL-1, TL-4, TL-7, the speech rows
of the section 8 table, P-1, P-3, P-8.
Review surface: `voice` (each row of the SPEC 5.1 state table, the notice sheet, the caption with
a 300-word transcript, denied, unavailable) in the composer and on the board.
Docs: `inputs/voice-capture.md`, `voice-transcriber.md`, `voice-ui.md`, `hoot/input-proxies.md`,
`hoot/_index.md`, `shared-ui/chat-kit.md`, `hoot/input-composer.md`, `shell/build-config.md`
(header), `shell/layout-and-design-system.md`.

**PU5. Live.**
Goal: Hoot follows while the student works and reacts rarely, in text.
Files: `lib/live/*`, `components/live/{LivePresenceChip,LiveCard,LiveRemark,LiveNotice}.tsx`,
`app/api/live/observe/route.ts`, `components/hoot/HootComposer.tsx`,
`components/whiteboard/BoardDialog.tsx` (36% column), `app/styles/live.css`,
`tests/e2e/live*.spec.ts`.
Port from: `modules/live`, `modules/composer/live-composer.tsx` (wiring only), `e2e/live*.spec.ts`,
`e2e/support/live.ts`, `e2e/fixtures/live`.
Criteria: L-1 to L-10, T-3. L-11 is void by the owner's decision (owner question 6).
Review surface: `live` (Following, Replying, Not following, acknowledgement outline, hint card,
collapsed and expanded card, board column at 1440 and card at 820 and 390).
Docs: `inputs/live.md`, `hoot/input-proxies.md`, `hoot/input-composer.md`,
`inputs/whiteboard-chrome.md`.

**PU6. Journeys, accessibility, full stack, readiness.**
Goal: the whole flow proven, and a branch that passes CI.
Files: `tests/e2e/journeys/*.spec.ts` (student turn with both inputs, keyboard only, interruptions,
reduced motion, privacy: no audio bytes to any Hoot origin and only the named storage keys),
`tests/e2e/a11y.spec.ts` (axe on every review surface, both themes), `tests/e2e/fullstack/*.spec.ts`
(only if PB6 wrote `ai-ta-backend/tests/e2e_server`; otherwise not written and reported as not run),
`docs/_archive/runs/2026-12-26-input-modes-ui.md` (commands and results, what no
automated test can show: Apple Pencil, palm, Scribble, on-screen keyboard, Safari pinch, wake
lock, real transcription, real model output).
Port from: `e2e/journeys/*`, `e2e/support/axe.ts`, `e2e/fullstack/*`, `e2e/review/*`.
Acceptance: every command above on the whole branch; `diff -r tests/fixtures/contract
/home/user/ai-ta-backend/tests/inputs/fixtures/contract`; `git push -u origin
claude/adoring-fermat-bkapm9`.
Review surface: the full set, re-captured, for the UI verifier's final pass.
Docs: final pass over `inputs/_index.md`, `hoot/_index.md`, `docs/index.json`.

## 5. Tests without keys, and CI

No provider key and no Supabase project are used anywhere. There is no production fallback; fakes
live only under `tests/` and `scripts/dev/mock/`.

| Layer | How |
|---|---|
| UI unit (vitest, Node) | Pure logic only, colocated `*.test.ts`: contract schemas against the fixtures, timeline fold and `toWork`, phrase ranges and insertion, draft store against a storage double, geometry, history, stroke stability, pointer policy fed synthetic events, render sizing, audio clock, phrase detector, PCM, transcriber against a socket double, Live policy with a fake clock |
| UI browser (Playwright 1.63.0, Chromium 1243) | The built app (`next build && next start`) against `scripts/dev/mock/mock-backend.mjs`, signing in through the mock. The provider socket is replaced with `page.routeWebSocket('wss://api.openai.com/v1/realtime**')` and a scripted server. Microphone: Chromium fake-device flags with a WAV per spec file. Pen and touch: Chrome DevTools Protocol input. `axe` on every surface |
| Backend unit | The shared conftest (`openai` stub, env fixture). Model calls are replaced at `call_structured` and at the `httpx` call of `secret.py`; pipeline functions of `server.py` are monkeypatched as the existing `/ask` tests do |
| Backend integration | Testcontainers pgvector for the migration, RLS and store tests (`integration` marker). Not run locally (no Docker); the migration and policies are rehearsed on the local PostgreSQL 16 if pgvector can be installed (PB1) |
| Full stack | UI against the real FastAPI app with scripted model calls (PB6 + PU6), only on that local Postgres; otherwise not run and said so |
| Not covered by any automated test | Real pencil and palm behaviour, on-screen keyboard, Safari, real audio, real transcription accuracy, real model reading quality, the provider's acceptance of the model ids and session configuration |

CI each pull request must pass:

| Repository | Jobs (all aggregated by the required `ci-passed`) |
|---|---|
| `ai-ta-student-ui` | `build` (npm ci, lint, build), `docs` (ownership bijection, size, `last_verified`), and the two jobs PU1 adds: `unit` (vitest) and `e2e` (Playwright Chromium; CI installs its browser) |
| `ai-ta-backend` | `quality` (ruff, added files blocking), `typecheck` (mypy, added files blocking), `unit`, `integration` (full suite on containers, then diff-cover at 95% of changed lines), `database` (migration drift + clean reset), `docs` |

Order, on staging and again at promotion: a person applies the additive migration to the
database, then the backend merges, then the UI. The backend tolerates a missing table (typed chats
unaffected, work turns answered with `saved: false`), and a UI that arrives before the backend
still answers typed turns; a work turn then fails honestly through S-5 and Talk stays hidden.

## 6. Owner questions (default assumed until answered)

1. **Apollo composers.** Default: out. Sketch and Talk are on the Hoot chat home only.
2. **Citations and scope on sketch and speech turns.** The source build let Hoot comment on a
   student's own drawing without a citation and skipped the off-topic check. The backend rules
   forbid both. Default: every work-turn reply goes through the same scope check and citation
   marker pass as a typed answer, so a remark about the student's arrow may carry a course citation.
3. **Where the sketch image lives.** Default: in the database row, at most 1.5 MB, deleted with
   the chat. Supabase Storage is the alternative if volume grows.
4. **Who can see drawings and transcripts.** Default: the student only, like chat messages today.
   Teachers and reports do not read them.
5. **Speech key.** Default: Talk uses `OPENAI_SPEECH_API_KEY` when set, else the main
   `OPENAI_API_KEY`, so speech is on wherever the backend runs. The trade-off is yours: on the
   main key there is no speech-only spending cap; a separate OpenAI project with a limit, set as
   `OPENAI_SPEECH_API_KEY`, gives one.
6. **Live with no switch.** The source held Live off in production until zero data retention was
   approved in writing, and `branching.md` rule 2 asks for risky work to sit behind an env flag
   that is off on prod. Default, per your instruction: no flag; Live reaches production with the
   next staging to main promotion. Where the production UI is built with `NEXT_PUBLIC_APOLLO_ONLY`
   the chat home, and so all of this, never renders.
7. **Applying the migration.** Default: a person applies `20261226120000_chat_message_work`
   (additive) to the staging database before the backend pull request merges, and to production
   before promotion. Where it is missing, typed chats are unaffected, and work turns are answered
   with the student told the drawing and transcript were not saved.
8. **Retention.** Default: none. Drawings and transcripts stay until the student deletes the chat.
   No consent record is written; the voice notice is a version check in the browser.
9. **Voice notice text.** Default: the source's `voice-2` text unchanged, including the sentence
   that OpenAI may keep audio up to 30 days. The whiteboard shows no notice (already decided).
10. **New UI packages and Node 22 in CI.** The backend `CLAUDE.md` and `conventions.md` rule 6
    require your explicit confirmation for a new package. The branch adds `zod`,
    `perfect-freehand`, and dev-only `vitest`, `@playwright/test`, `@axe-core/playwright`, and the
    UI pull request lists them at its top as awaiting that confirmation before merge. CI moves
    from Node 20 to 22 (vitest needs it). The backend adds no package.
11. **Models.** Default: reading and Live observation use the model already pinned for the Apollo
    stages; the tutor reply uses the pinned solver model with the sketch attached. That these
    accept images and that the transcription session is accepted is unverified without a key:
    run `python scripts/check_input_models.py` on staging once keys are set.
12. **iPad with Apple Pencil.** Default: ship to staging without a device pass; do one before
    promotion to main.
13. **Rate limits.** Default: 20 speech tokens and 60 Live observations per student per 10
    minutes, per server process (4 processes run, so up to four times that).
