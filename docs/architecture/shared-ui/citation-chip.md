---
doc: shared-ui/citation-chip
description: CitationChip boxed source chip and the /source viewer that opens the cited PDF, scrollable, with the passage highlighted
owns:
  - components/CitationChip.tsx
  - app/source/page.tsx
  - lib/source/highlight.ts
  - app/styles/source-viewer.css
related: [shared-ui/chat-kit, hoot/chat-home-page, apollo/report-panel, apollo/api-client, hoot/qa-proxies]
last_verified: 2026-12-07
stub: false
---

# CitationChip and the source viewer

One boxed source chip in a `.sources` row: mono capitals in a ruled box, full
ink (never muted). Used everywhere a source is listed. No hover card: it only
repeated the label (removed 2026-12-07).

## Interface
- named `CitationChip({ meta: CitationMeta, index?: number })` →
  `<li class="citation-chip">` holding a `.citation-chip__label` (an `<a
  class="…--link" target="_blank">` when the source resolves, else a `<span>`)
  with an optional `.citation-chip__num` cell (`index`, the superscript numeral
  it answers to) and `.citation-chip__text`. Surrounding `[ ]` are dropped.
- `CitationMeta = {label, doc_type?, file?, page?, ocr_conf?, bbox?, thumb?,
  excerpts?, teacher_upload_id?, upload_id?, doc_id?}` (exported here). Link
  keys: structured citations carry `teacher_upload_id`; report review pointers
  pass `upload_id`/`doc_id`. `excerpts` is the cited chunk text (backend
  `citations/formatter.py`, ≤4 per page, ≤600 chars each).
- `/source?upload_id=N|doc_id=N&page=P#q=<JSON excerpts>&t=<title>` — the
  viewer page. Excerpts and title ride in the hash so they never reach a server.
- `highlightRects(items, excerpts) → PdfRect[]` (`lib/source/highlight.ts`,
  pure, tested in `scripts/dev/tests/highlight.test.mjs`).

## Data flow
Chip with an id → link to `/source`. The viewer: `ensureActiveSession`, then
`/api/materials/file-url` mints a 5-minute signed URL, `pdfjs-dist` (dynamic
import; worker via `new URL('pdfjs-dist/build/pdf.worker.min.mjs',
import.meta.url)`) loads it. It looks for the excerpts on the cited page, then
P+1, then P−1, and opens at the first page that matches ("passage found on
p. N"). The whole document is one scroll: every page is a sized placeholder
(`PdfPage`), and an IntersectionObserver on the scroller draws pages within
1600px of the viewport and frees the rest. Every drawn page paints
`.source-viewer__mark` highlighter strokes (translucent yellow, multiply) over
any excerpt found on it. The view lands centred on the first highlight.
"Page N of M" tracks the page at mid-viewport; "Back to highlight" returns to
it, and "Open PDF" mints a fresh URL for the browser's own viewer at the
current page.

Matching (`highlightRects`): words are lowercased and NFKD-folded, so ligatures
and accents still match. Page words covered by any 3-word shingle of the excerpt
are marked. Runs bridge up to 3 unmatched words, and only runs of
≥ max(3, min(8, ⌈len/2⌉)) marked words survive, so phrases the passage merely
shares with the page stay unpainted. Character ranges are spread evenly over an
item's width, and touching boxes on one line are merged.

## Invariants & gotchas
- `bbox` cannot place the highlight: `app.chunks` has no bbox column, so it is
  always null. Text matching is the only locator.
- Excerpts found nowhere → a neutral Notice and no highlight. Mathpix-only
  pages (scans) have no text layer, so they always land here.
- One canvas per page, so renders never share a canvas; a page leaving the
  near band cancels its render. Placeholders use the target page's size until
  a page is drawn and reports its own (`onSize`); browser scroll anchoring
  keeps the view steady when a page above changes height.
- Page `offsetTop` is measured against `.scroller` (made `position: relative`
  in `source-viewer.css`).
- Consumers: `components/chat/SourceNotes` (Hoot answers under
  `NEXT_PUBLIC_SHOW_CITATION_PREVIEWS`, and Apollo's Hoot asides; both linkable) and `ApolloReportPanel` review pointers (no numeral, no excerpts,
  so the page opens unhighlighted). `MathMarkdown`'s built-in sources list
  writes the same markup by hand.
- Chip styles live in `app/styles/shell.css`. Viewer styles live in
  `source-viewer.css`, where the PDF sheet stays white in either theme.
- Mock: `GET /__mock/sample.pdf?upload_id=N` serves `materialPdf(N)`, a PDF
  with each fixture's excerpt typeset on its page (calcText512 one page late).

## Env flags
`NEXT_PUBLIC_SHOW_CITATION_PREVIEWS` (read by `app/page.tsx`): when on, Hoot
answers get linkable chips. When off, chips are labels only.

## Related
`shared-ui/chat-kit`, `apollo/report-panel`, `hoot/qa-proxies` (file-url proxy).
