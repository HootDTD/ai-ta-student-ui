---
doc: shared-ui/_index
description: Shared presentational components router
owns: []
related: []
last_verified: 2026-12-21
stub: false
---

# shared-ui — components reused across both surfaces

Presentational chrome, primitives and renderers imported by **more than one**
page/domain. Apollo-only components live under `apollo/`, Hoot-only shell
pieces under `hoot/`.

| Doc | One-liner | Owns |
|---|---|---|
| [ui-primitives.md](ui-primitives.md) | Menu, Popover, Sheet, Disclosure, tabs, ConfirmInline, Notice, Meter, Tally | `components/ui/*`, `primitives.css` |
| [owl.md](owl.md) | Sprite owl mascot, flight, dark-theme filter | `components/owl/*`, `owl.css` |
| [wait-line.md](wait-line.md) | Wait row: rolling sentence, stage trail, flying owl | `components/wait/*`, `waits.css` |
| [chat-kit.md](chat-kit.md) | Transcript, Turn, Composer, JumpToLatest, SourceNotes | `components/chat/*`, `composer.css` |
| [entry-chrome.md](entry-chrome.md) | Boot screen, entry wordmark, sign-in form | `AuthBrand`, `BootScreen`, `SignInForm`, `auth.css` |
| [math-markdown.md](math-markdown.md) | The single text renderer (kinds) | `MathMarkdown`, `prose.css`, `math.css` |
| [text-preprocessing.md](text-preprocessing.md) | Tokenizer, ASCII-math upgrader, citation markers | `lib/text/*` |
| [citation-chip.md](citation-chip.md) | Numbered source note; `/source` PDF viewer highlights the cited passage | `CitationChip`, `app/source/page.tsx`, `lib/source/highlight.ts`, `source-viewer.css` |
| [section-viewer.md](section-viewer.md) | `/source/section`: stored web-textbook section with cited passages marked; highlight link to the original page | `app/source/section`, `lib/source/section.ts`, `lib/source/textFragment.ts` |
| [special-chars-palette.md](special-chars-palette.md) | Math-character keypad (folded by the composer) | `SpecialCharsPalette` |

## Cross-cutting invariants
- **One renderer.** Every user-visible string that may hold markdown or math
  goes through `MathMarkdown` with the `kind` that matches its provenance
  (`model`, `inline`, `plain` for student text, `authored`). `react-katex` is not used.
- One owl per view carries `flight`; the pose never encodes a grade.
- Wait and transcript visuals are `aria-hidden`; each transcript has exactly one
  live region.
