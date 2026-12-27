# Whiteboard and speech inputs: student UI run log

**Date:** 2026-12-27 · **Branch:** `claude/adoring-fermat-bkapm9`, into `staging` (merged up to #81)
**Plan:** [2026-12-26-input-modes-port-plan.md](../plans/2026-12-26-input-modes-port-plan.md), UI track

## What a person must do

1. Confirm the new packages: `zod` and `perfect-freehand`, and for development `vitest`,
   `@playwright/test` and `@axe-core/playwright`. CI and local work move from Node 20 to 22.
2. Merge the backend pull request, with its migration applied, before this one.
3. Try it on an iPad with a Pencil before promotion to production; the last section says why.

There is no feature flag. Talk hides itself when the server has no speech key.

## Found and fixed while testing

- The chat home had no main landmark, and an open chat had no heading.
- The dropzone's hidden file field was a second, unnamed "add image" control for screen readers.
- "Symbols" was announced as "Show special characters", so speech control could not find it. This
  is the shared composer, so Apollo's button has the new name too.
- With reduced motion, transcript rows were drawn one frame at their old place while an answer
  streamed in. Fixed in `Turn`, so for Apollo too.
- After signing out in Apollo, or when a session had expired, the next student to sign in in that tab found
  the last one's drawing and words in the composer. A turn that failed after its student had signed out went
  to the next one as well, and the list of chats was then loaded for the wrong student (that last part is
  older than the inputs). All three are fixed in the chat home.

## What ran

| Check | Result |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | clean |
| `npm test` | 498 passed |
| `npm run e2e`, Chromium | 598 passed, 27 minutes in one run; CI splits it into three |
| `npm run review` | 510 pictures: 85 states, three sizes, both themes |
| axe on each of those 510 | no violation (run once by hand; CI checks every state in one size per theme) |
| `npm run e2e:fullstack` | 3 passed |
| `node --test scripts/dev/tests/*.test.mjs` | 126 passed |
| `scripts/dev/mock/verify.mjs` through the built app | all passed |
| docs ownership, size, `last_verified` | 0 errors, 11 soft size warnings |

Contract fixtures equal the backend's copy, except `work.sketch-too-large.json`, which is only here.

The full-stack specs ran the built app against `ai-ta-backend/tests/e2e_server`: a sketched and
spoken turn, a follow-up that remembers it, the stored drawing after a reload, a Live hint, and a
typed turn. Sign-in, retrieval and the models are scripted there; the database is real.

## What no automated test here can show

- Apple Pencil: pressure, hover, palm rejection, Scribble, double tap. Pen and touch are imitated in Chromium.
- Safari, on iPad or Mac: pinch, the on-screen keyboard, wake lock, microphone prompts. WebKit is not installed here.
- Real speech: the microphone plays a file and the transcription service is scripted.
- What the real models read in a drawing, remark on, or answer.
- A screen reader. axe checks markup and contrast, not what it is like to listen to.
