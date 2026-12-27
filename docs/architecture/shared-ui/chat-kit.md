---
doc: shared-ui/chat-kit
description: Shared chat transcript, turn row, composer, jump link and source notes used by Hoot and Apollo
owns:
  - components/chat/Transcript.tsx
  - components/chat/Turn.tsx
  - components/chat/Composer.tsx
  - lib/chat/enterKey.ts
  - components/chat/JumpToLatest.tsx
  - components/chat/SourceNotes.tsx
  - app/styles/composer.css
related: [hoot/chat-home-page, hoot/input-composer, hoot/chat-shell, apollo/chat, shared-ui/math-markdown, shared-ui/citation-chip, shared-ui/special-chars-palette]
last_verified: 2026-12-27
stub: false
---

# Chat kit (`components/chat/`)

Both chats (Hoot home in `app/page.tsx`, Apollo in `ApolloChat`) render with
these pieces; each page keeps its own state, transports and handlers.

## Interface
- **`Transcript({ conversationKey, status, children })`** — the single
  persistent `sr-only <p role="status" aria-live="polite">` (mounted empty;
  `status` is the stage sentence while waiting and `''` otherwise) plus
  `.rows.transcript`. Switching `conversationKey` fades the whole transcript
  (`AnimatePresence mode="wait"`); rows sit in an inner `AnimatePresence`.
- **`Turn({ speaker, label, sublabel?, owl?, busy?, inScope?, children })`**
  (forwardRef) — `motion.div.row.turn[data-speaker]`, speaker ∈
  `student|hoot|apollo|hoot-aside`; rises in, fades out,
  `layout="position"`. Under `prefers-reduced-motion` rows neither fade, rise nor use `layout`
  (it draws each row one frame at its old place while an answer streams in),
  and `Transcript` swaps conversations at once (`MotionConfig` alone keeps both). Student rows get `.band`; `busy` sets `aria-busy` on the
  body; `inScope={false}` sets `data-in-scope=false` (dashed aside rule). The
  label text is wrapped in `span.row__name` so a page can hide the name
  visually while keeping the owl (Apollo's bubble transcript does).
  Must be a direct child of Transcript's `AnimatePresence`, keyed by a stable
  message id.
- **`Composer`** (forwardRef → `ComposerHandle { clear(); restore(text); focus(); caret(); replace(text, moveCaret) }`) — owns its
  draft so typing never re-renders the transcript. Props: `onSend(text)`,
  `placeholder?`, `busy?`, `blocked?`, `attachments?`, `onAddFiles?`,
  `onRemoveAttachment?`, `symbols?` (default true; folds
  `SpecialCharsPalette` in controlled mode), and Apollo's additive
  `sendLabel?`, `extraActions?`, `header?`, `mode?` (`data-mode`, `"ask"` =
  dashed frame), `inputDisabled?`, `draftStore?` (a parent ref mirroring the
  draft, so an unmounted composer remounts with it), and Hoot's `trayLead?` (shown
  first in the tray: the sketch) and `sendable?` (something else is ready to go).
  SEND is disabled when `busy || blocked || (!draft.trim() && no attachments &&
  !sendable)`; Cmd/Ctrl+Enter sends.
  With `enterSends` (every Apollo level; Hoot chat does not pass it) Enter also
  sends and does nothing while SEND is disabled; `sendsOnEnter` (`enterKey.ts`,
  pure) leaves Enter a new line with Shift or Alt, during input-method
  composition and on a coarse pointer. The keys are then spelled out in the
  action row where it has room (`.composer__keys`, session CSS).
  The attachment tray (`.composer__tray`) is always mounted and folds by grid rows like the palette. Its photo help shows with photos or a drag, not for `trayLead` alone.
  With `onAddFiles` the frame is a `react-dropzone` target (`noClick`) and an
  Image toggle appears; the dropzone's own file field is hidden from screen readers, because that
  toggle is the same control. A toggle's name begins with the word it shows, for speech control. The parent calls `clear()` once it accepts the send, and
  `restore(text)` puts the draft back if a send fails after that. Hoot's dictation uses `caret()` (where
  typing would go on) and `replace()`, which renders at once, moves the caret with the text and keeps
  its end in view if it was.
- **`JumpToLatest({ visible, onJump })`** — fading `.link--ui`
  "Jump to latest ↓"; needs a `position: relative` parent (`.dock__inner`).
  Used by Hoot only (Apollo always re-pins).
- **`SourceNotes({ text, citations, linkable })`** — the single row of
  numbered source chips (`section.sources`) under a `kind="model"` answer. Chips follow the order of the
  bracket markers in `text` (`citationLabels` from `MathMarkdown`), matched to
  `citations` metadata by normalized label (case, whitespace and a space
  after `§` ignored); uncited metadata follows. Each is a
  `CitationChip` with its numeral; `linkable={false}` strips metadata. Pair with
  `<MathMarkdown notes={false}>` so only one list renders.

## Invariants & gotchas
- One live region per transcript (this one). Wait rows use
  `WaitLine externalStatus` / `aria-hidden` bodies, never their own region.
- Hoot renders `SourceNotes linkable` only under
  `NEXT_PUBLIC_SHOW_CITATION_PREVIEWS` (with `notes={false}` on the answer);
  without the flag the renderer's own plain list shows. Apollo asides always
  use `SourceNotes linkable`.
- `composer.css` (components layer) styles `.composer*` and overrides the
  palette grid inside it.

The key hint (⌘↵, or ↵ with `enterSends`) is a `<kbd class="composer__hint">` inside the Send button (`.composer__send`; hidden below 680px); the button's accessible name stays `sendLabel` and `#composer-hint` still describes the textarea.
