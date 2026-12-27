---
doc: shared-ui/text-preprocessing
description: Import-free text tokenizer, ASCII-math upgrader and citation-marker helpers behind MathMarkdown
owns:
  - lib/text/preprocess.ts
  - lib/text/asciiMath.ts
  - lib/text/citations.ts
related: [shared-ui/math-markdown, shared-ui/chat-kit]
last_verified: 2026-12-26
stub: false
---

# Text preprocessing (`lib/text/`)

Pure, import-free modules so the renderer tests can load them under plain
Node (`node --test scripts/dev/tests/*.test.mjs`).

## Interface
- **`preprocess.ts`**
  - `tokenize(source, markdown = true, streaming = false): Piece[]` — splits a
    string into `text`, `protected` (code spans/fences and escapes that must not
    be read as math), `literal` (characters that must render literally),
    `inline` / `display` math (`$..$`, `$$..$$`, `\(..\)`, `\[..\]`,
    `\begin{env}..\end{env}`), `bracket` (a `[...]` that may be a citation) and
    `pending` (an unterminated math span, partial `\begin{`, trailing `\` or an
    unclosed bracket at the tail while `streaming`). With `markdown=false` it
    is the `plain` tokenizer: only explicit delimiters count as math.
  - `literalMarkdown(value)` — escapes a literal piece for Markdown (numeric
    entities).
  - `mathMarkdown(piece, inline?)` — emits the `$`/`$$` Markdown for a math
    piece. A value holding a dollar (`$p=\$3$`) is wrapped as `$$ … $$`:
    remark-math has no escapes, so inside a single-`$` span the `\$` would
    close the equation and set the prose after it as math. A `[...]` or link
    label is always one piece and its `(url)` is left as written. For such math
    inside one, `tokenize` rewrites the label's math in place, inline (display
    math too); a label `citationLabel` recognizes is left untouched.
- **`asciiMath.ts`**
  - `symbolicToTex(source)` — (used by `upgradeAuthored` and the renderer tests) translates a SymPy-style / ASCII expression
    (`**`, `<=`, `sqrt`, `sin`, …) to TeX, or `null` when any token is outside
    the closed vocabulary; appends `= 0` when the source has no `=` (backend
    expressions are residuals).
  - `upgradeAuthored(source)` — no-op when the text already has `$`, `\(`,
    `\[`, a backtick or a URL. Otherwise a `name — expression` tail goes
    through `symbolicToTex`, and the rest through the prose scanner: it finds
    each maximal run of mathematical tokens inside the sentence ("let u = x^2
    + 1 so that du = 2x dx"), translates it to `$..$`, and leaves every other
    character alone. A run needs an operator, a function or a head word
    (`sum`, `lim`, `integral`, …) with an operand; a lone letter counts when
    it stands as its own word. Guards: `a`/`A`/`I` are words unless an
    operator sits beside them, hyphenated terms (`p-series`) and economics
    abbreviations (`GDP = 560`) stay prose, a unit after a number ends the
    run (`g = 9.81` m/s²), `p. 12` is a page, a spaced parenthesis holding a
    relation is an aside (`u` `(n = 1)`), and bare numbers need a relation.
    A run that does not translate stays as text.
- **`citations.ts`**
  - `citationLabel(marker)` — returns the label of a `[Title, p. N]` /
    `[Title, p. N-M]` marker, or of a section-anchored `[Title, §8.2]` /
    `[Title, §A.1]` marker (web sources have no pages), else `null`.
  - `CITATION_LOCATOR` — the regex source for the part after the comma, shared
    with `MathMarkdown`'s `Citations:` trailer so both read one grammar. It
    is narrower than the backend's marker pattern
    (`citations/formatter.py::CITATION_MARKER_PATTERN`): a section locator is
    alphanumeric parts joined by `.` or `-` (`§8.2`, `§A.1`, `§8-2`), where
    the backend accepts any run without `]` or `,`.
  - `externalSourceUrl(value)` — the value when it is an absolute http(s) URL
    that `new URL` parses, without whitespace, quotes or angle brackets, else
    `null` (used by `CitationChip` and the section viewer).
  - `shiftIntoWindow(left, right, width, gutter?)` — how far to move a box so the
    window does not cut it; 0 when it fits.
  - `placeNote(note, number, width, height, gutter?)` — where to put a citation's
    note: `null` to leave it (beside its number and inside the window; a note
    ending exactly at the right edge was squeezed and moves), else `{left, top}`
    below the number, above it when there is no room below.
  - `citationNumber(labels, label)` — 1-based index of `label`, appending it
    if new (first-appearance numbering).

## Invariants & gotchas
- No imports: these files must run in Node without the Next/TS toolchain
  (`renderer.test.mjs` imports the `.ts` files directly).
- The ASCII upgrader is a stopgap for backend content that has no LaTeX at
  source. Unknown words decline the whole candidate so prose never turns into
  italic letter products. Extending it means adding fixtures to
  `scripts/dev/tests/fixtures.json`.
- `pending` pieces are dropped by renderers while streaming; after the stream
  ends the same text tokenizes normally, so nothing is lost.
