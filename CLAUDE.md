# AI-TA Student UI

Next.js 15 App Router app — the student-facing client of Hoot (chat with
citation-backed answers, invite-link course join, the Apollo teaching session,
and the AI-use report viewer). Talks to the FastAPI backend (port 8000 in dev)
through `/api` proxy routes; auth via Supabase.

> This repo is part of the Hoot AI-TA workspace. If a workspace-level
> `CLAUDE.md` wasn't loaded (session opened inside this repo), read
> `../ai-ta-backend/docs/shared-architecture/README.md` for the full cross-repo
> doc map, conventions, security, and product context.

## Doc tree — navigate docs first, code second

`docs/architecture/` describes this repo's code; each doc declares `owns:`
globs in its frontmatter and is the authority on those files. Start at
`docs/architecture/_overview.md`, then the domain index:

- `docs/architecture/shell/_index.md` — build/CI config, root layout + design system (fonts, tokens, `app/styles/*`), theme + motion, top-bar chrome, auth client, session refresh, feature flags, SSE reader
- `docs/architecture/shared-ui/_index.md` — UI primitives, owl, wait line, chat kit, entry chrome, `MathMarkdown` + `lib/text/*`
- `docs/architecture/hoot/_index.md` — chat home, Hoot shell pieces, join flow, report viewer, Hoot `/api` proxies
- `docs/architecture/inputs/_index.md` — whiteboard, speech and Live: wire contract, timeline, draft, the board
- `docs/architecture/apollo/_index.md` — Apollo session, browse, report, KG, progress, API client, Apollo `/api` proxies

`docs/index.json` maps every owned file to its doc.

Never read a source file to understand the *system* — that's what the docs are
for. Read code only to make the change.

**Drift contract:** before editing a source file, load its owner doc. After
editing code, update the owner doc in the same commit and bump
`last_verified`. Stale docs are worse than no docs.

## Dev

```bash
npm run dev   # port 3001
```

Backend must be running on :8000 (see `../ai-ta-backend/CLAUDE.md`), or use
the dependency-free mock backend instead: `scripts/dev/mock/README.md`.

```bash
npm run typecheck && npm test    # types; unit tests beside the code in lib/
npm run e2e                      # Playwright (Chromium): builds the app, runs it on the mock backend
npm run e2e:fullstack            # the same browser on the real backend with scripted models (needs its local database)
npm run review                   # screenshots of the input surfaces into test-results/review/
node --test scripts/dev/tests/*.test.mjs   # renderer and Apollo helper tests (not in CI)
python3 scripts/docs/check_owns_coverage.py --check-size   # docs lint (CI job `docs`)
```
