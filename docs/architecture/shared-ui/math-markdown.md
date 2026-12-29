---
doc: shared-ui/math-markdown
description: The single text renderer (MathMarkdown kinds), prose.css and math.css
owns:
  - components/MathMarkdown.tsx
  - app/styles/prose.css
  - app/styles/math.css
related: [shared-ui/text-preprocessing, shared-ui/chat-kit, shared-ui/citation-chip, hoot/chat-home-page, apollo/chat, apollo/problem-panel, apollo/report-panel]
last_verified: 2026-12-29
stub: false
---

# MathMarkdown

The one renderer for every user-visible text string that may hold markdown or
math. `react-katex` is no longer used anywhere.

## Interface
- default `memo(MathMarkdown)({ children: string, kind?, streaming?, notes? })`.
  `cite={false}` (model kind) leaves `[Title, p. N]` / `[Title, §8.2]` brackets and a trailing `Citations:` block as literal
  text; the AI-use report viewer uses it because that document quotes student prompts.
  | `kind` | Use for | Output |
  |---|---|---|
  | `"model"` (default) | LLM prose (Hoot answers, Apollo/aside replies, report narrative) | `<div class="prose">`: `react-markdown` + `remark-math` + `remark-gfm` + KaTeX. `[Title, p. N]` markers (and the page-less `[Title, §8.2]` shape of web sources) become numbered `sup.cite > button` notes (label in a small popover on focus/click) and, unless `notes={false}` or `streaming`, a trailing `section.sources` row of boxed, numbered source chips (same markup as `CitationChip`, labels only). A trailing `Citations: [...]` line is stripped. |
  | `"inline"` | short LLM strings inside a sentence/label | `<span class="prose-inline">`, block elements flattened, so it is safe inside `<p>`, `<li>`, buttons, headings. Runs `upgradeAuthored` first, so a feedback line with ASCII math and no TeX is typeset too |
  | `"plain"` | anything the student typed, machine text | `<span class="plain">`: no markdown; characters and line breaks kept, except the blank lines right before and after a displayed equation (it is a block with its own margins); math only inside explicit `$..$` / `\(..\)` / `\[..\]` |
  | `"authored"` | problem statements, reference text, topic/concept names | `plain` after `upgradeAuthored` (typesets the ASCII math inside the prose); an escaped `\$` shows as `$` |
  `streaming` withholds an unterminated `$`, `$$`, `\(`, `\[` or `\begin{..}`
  at the tail (a `pending` piece) until it closes. `skipHtml` is on.
- named `normalizeMath(source, inline?, streaming?, labels?, prefix?)` —
  tokenizes, numbers citations into `labels`, promotes lone/display math to
  `$$` blocks (indented inside list items), and puts a space between two inline
  equations written back to back. Renderer-internal; no other module
  imports it.
- named `citationLabels(text)` — distinct citation labels in numeral order
  (used by `chat/SourceNotes`).

## Rendering details
- `safeKatex` wraps `rehype-katex` (`strict: "ignore"`): any expression that
  fails to parse is replaced whole by `code.math-literal` showing the source,
  never red KaTeX error text.
- `span.katex-display` is a `Display` that becomes focusable (`tabIndex=0`,
  `role="math"`) only when it overflows horizontally.
- A citation's note is left where the browser opens it when that is beside its
  number, uncovered and inside the window. Otherwise `placeByNumber` (with
  `placeNote`) puts it under the number, or above it when the window would cut
  it. It is measured against the button's text, since the button has no height.
- Tables are wrapped in a scrollable `.prose-table` region; `pre[data-lang]`;
  `h2[data-section]` slug; links open in a new tab.
- `prose.css` (components layer) styles `.prose`, `.prose-inline`, `.plain`,
  tables, code. `math.css` is **unlayered** and imported in `app/layout.tsx`
  after KaTeX's CSS (display overflow, mobile display indent, `.katex-error`).

## Invariants & gotchas
- **`React.memo` is load-bearing.** `react-markdown` rebuilds its pipeline
  every render; an un-memoized render re-parses the whole KaTeX scrollback.
  Every call site passes **one string child and primitive props only**; an
  object/array/callback prop or several JSX children defeats the memo.
- `MathMarkdown` renders its own wrapper; do not wrap it in another `.prose`.
- Choose `kind` by provenance (table above); student text is always `plain`.
- The client printable report's `mdToHtml` in `app/page.tsx` is a separate
  string → HTML path for a print window and does not use this renderer.
- Backend content is ASCII math with no LaTeX at source; `upgradeAuthored`
  typesets it on every `authored` and `inline` surface, so problem text, topic
  names, reference statements and feedback lines all read the same.
  `plain` (student text) is never upgraded: what the student typed stays
  literal.
- Tests: `node --test scripts/dev/tests/*.test.mjs` (renderer fixtures in
  `scripts/dev/tests/fixtures.json`).

## Related
`shared-ui/text-preprocessing` (tokenizer, ASCII math, citation markers),
`shared-ui/chat-kit` (`SourceNotes`).
