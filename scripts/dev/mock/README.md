# Mock backend (local preview only)

A dependency-free stand-in for the FastAPI backend and Supabase sign-in, so the student UI can be run and
looked at with no secrets and no real services. It serves canned fixtures; nothing leaves your machine. It
refuses to start when `NODE_ENV=production` or on Railway.

## Run

Terminal 1, from the repo root:

```bash
node scripts/dev/mock/mock-backend.mjs          # http://127.0.0.1:8787
```

Terminal 2:

```bash
AI_TA_API_BASE_URL=http://127.0.0.1:8787 \
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8787 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=mock-anon-key \
NEXT_PUBLIC_SHOW_CITATION_PREVIEWS=1 \
npm run dev                                     # http://localhost:3001
```

Open http://localhost:3001 and sign in with any email and password. Apollo is at `/apollo`, progress at
`/apollo/progress`. Add `NEXT_PUBLIC_APOLLO_ONLY=1` to the second command to preview the pilot (Apollo-only)
deployment.

## Check it

```bash
node scripts/dev/mock/verify.mjs --mock http://127.0.0.1:8787                               # mock only
node scripts/dev/mock/verify.mjs --mock http://127.0.0.1:8787 --next http://127.0.0.1:3001  # + pages and /api proxies through Next
node scripts/dev/mock/verify.mjs --mock http://127.0.0.1:8787 --next http://127.0.0.1:3001 --scenarios   # + magic words (~1.5 min)
```

`--mock` has no default, because the check resets the mock it is given.

## Switches

Three ways, none needing a code edit (see `lib/config.mjs` for the full list and values):

1. Environment at start: `MOCK_PORT`, `MOCK_HOST`, `MOCK_SPEED` (0 = no artificial delay).
2. Control plane while running: `GET /__mock/state`, `GET /__mock/set?speed=0`, `…/set?empty=classes,chats`,
   `…/set?done=<profile>`, `…/set?turn=slow|fast|normal`, `…/set?level=1..5`,
   `…/set?longproblem=1` (sessions serve a long problem statement with a table),
   `…/set?tableproblem=1` (a statement with a list, maths and a table wider than the pane).
   `…/set?speech=on|off|503|429` (off: speech reports itself unavailable; 503 and 429: it is offered, but every
   token request fails).
   `…/set?reading=on|unreadable|empty|429|502` (what `POST /work/read` answers when an Apollo composer has a
   sketch read into its text box).
   Apollo stages (off by default; `MOCK_STAGES` at start): `…/set?stages=4` or `stages=1,2,3,4,5` serves the
   stage picker; `…/set?withdrawn=<problem id>` pulls a problem; `…/set?finished=1` makes stage sessions
   started from then on already finished (recap or graded report). Attempted problems stay offered at
   every level, and `stages.sessions` names the finished session to reopen (not stage 4). The last problem of each
   concept has no practice steps, so a difficulty holding only that one is empty at stages 1 to 3.
3. Magic words typed into a composer, as `/word` or `/word arg` (stripped from the message before it is used):
   - Hoot chat: `/slow`, `/drop` (stream dies mid-answer), `/err`, `/http <status>`.
   - Hoot turn with a sketch or speech, also: `/unreadable` (nothing is stored), `/noreading` (answered without
     `interpretation`), `/unsaved` (answered, drawing not stored), `/dropped` (turn stored, stream cut before
     `interpretation`).
   - Apollo turn: `/slow`, `/fast`, `/long`, `/done` (auto-done turn), `/cover`, `/cover-all`, `/cover-dup`
     (coverage celebrations), `/oos` (out-of-scope aside), `/lookupfail`, `/drop`, `/drop-after-reply`,
     `/err <code>`, `/err-pre <code>`, `/err-after-reply <code>`.
   - Grading on Done: `/band advanced|intermediate|beginner`, `/grade <profile>`, `/pending <band>`.
   - Practice turn (stages 1 to 3): its own words, listed at the top of `routes/apollo-practice.mjs`, which also serves hints and "I need more help".

## Layout

`mock-backend.mjs` (server), `routes/{hoot,inputs,apollo}.mjs`, `lib/` (config, auth/GoTrue, http, state, errors,
session helpers),
`fixtures/` (classes, chats, Hoot answers with math/tables/citations, Apollo problems in both ASCII and LaTeX,
sessions, KG entries, Done reports per band, progress, AI-use reports), `verify.mjs`.

`routes/inputs.mjs` serves speech, Live, stored sketches and `POST /work/read`; its fixtures are the contract bodies in
`tests/fixtures/contract/`. The chat `chat-with-work` (Fluid Mechanics) has a sketched and spoken turn and a
sketch-only one. `npm run e2e` starts this mock itself.

Stage files: `routes/apollo-practice.mjs`, `fixtures/apollo-practice.mjs` and `verify/apollo-practice.mjs`
belong to the practice stages; `…-exam.mjs` to the Exam; `fixtures/apollo-stages.mjs` and
`verify/apollo-stages.mjs` to the picker, start and snapshot. Practice and Exam work describes its switches in
the header comment of its own files and does not edit this README, `lib/`, `mock-backend.mjs` or
`routes/apollo.mjs`.
