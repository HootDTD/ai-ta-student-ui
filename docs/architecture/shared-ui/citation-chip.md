---
doc: shared-ui/citation-chip
description: CitationChip boxed source chip with hover card and optional source-PDF link
owns:
  - components/CitationChip.tsx
related: [shared-ui/chat-kit, hoot/chat-home-page, apollo/report-panel, apollo/api-client, hoot/qa-proxies]
last_verified: 2026-12-06
stub: false
---

# CitationChip

One boxed source chip in a `.sources` row: mono capitals in a ruled box, full
ink (never muted), the same look the pre-revamp chips had. Used everywhere a
source is listed.

## Interface
- named `CitationChip({ meta: CitationMeta, index?: number })` →
  `<li class="citation-chip">` holding a `.citation-chip__label` (a `<button
  class="…--link">` when the source resolves, else a `<span>`) with an optional
  `.citation-chip__num` cell (`index`, the superscript numeral it answers to;
  omit when nothing in the text points at the chip) and `.citation-chip__text`.
  Surrounding `[ ]` on the label are dropped (the box is the bracket).
- When the meta has `doc_type`, `file`, a page, an OCR confidence or a
  `thumb`, an `aria-hidden` `.citation-chip__preview` hover card follows:
  eyebrow (`doc_type || "Reference"`), file, "p. N · OCR x%", and the
  `next/image` thumbnail.
- `CitationMeta = {label, doc_type?, file?, page?, ocr_conf?, bbox?, thumb?,
  teacher_upload_id?, upload_id?, doc_id?}` (type exported here). The last
  three are the optional link keys: structured citations carry
  `teacher_upload_id`; report review pointers pass `upload_id`/`doc_id`.

## Data flow
When `sourceQuery` resolves a numeric id (`upload_id ?? teacher_upload_id`,
else numeric `doc_id`), the label is a button ("Open the source PDF in a new
tab") that inverts to the ink block on hover/focus. Click: open a blank tab
synchronously (popup blockers need the gesture), authenticated fetch to
`/api/materials/file-url?upload_id=|doc_id=` mints a short-lived signed URL,
the tab navigates to it with `#page=N` when the meta has a page. Any failure
closes the tab quietly. Without an id the chip is a static box.

## Invariants & gotchas
- Consumers: `components/chat/SourceNotes` (Hoot answers under
  `NEXT_PUBLIC_SHOW_CITATION_PREVIEWS`, linkable; Apollo asides, never
  linkable) and the review pointers in `ApolloReportPanel` (no numeral).
  `MathMarkdown`'s built-in sources list writes the same markup by hand (it
  has labels only), so every source list looks the same.
- Styles (`.citation-chip*`, `.sources`) live in `app/styles/shell.css`. The
  hover card is positioned against `.sources`, not the chip: it hangs under
  the whole row, so it cannot run off the column's right edge.

## Env flags
`NEXT_PUBLIC_SHOW_CITATION_PREVIEWS` (read by `app/page.tsx`): on, Hoot
answers get linkable chips with hover cards; off, the label-only chips.

## Related
`shared-ui/chat-kit`, `apollo/report-panel`, `hoot/qa-proxies` (file-url proxy).
