---
doc: shared-ui/section-viewer
description: /source/section, the stored text of a web-sourced textbook section with the cited passages marked, and the text-fragment link that highlights the same passage on the original page
owns:
  - app/source/section/page.tsx
  - lib/source/section.ts
  - lib/source/textFragment.ts
related: [shared-ui/citation-chip, shared-ui/math-markdown, shared-ui/text-preprocessing, hoot/qa-proxies]
last_verified: 2026-12-21
stub: false
---

# Section viewer (web sources)

A web textbook has no PDF, so its citation chip opens this page instead of
`/source`. It is the web counterpart of the PDF viewer: the section as Hoot
stored it, the cited passages marked, and a button out to the original.

## Interface
- `/source/section?doc_id=N#c=<chunk ids>&t=<title>`: the document in the
  query; the cited chunk ids and the label in the hash, which never reaches a
  server. Built by `CitationChip`.
- `withTextFragment(url, passages) -> string` and `fragmentTargets(passages)`
  (`lib/source/textFragment.ts`, pure, tested in
  `scripts/dev/tests/textFragment.test.mjs`).
- `citedChunkIds(hash value)`, `splitAtGraph(text, title)`,
  `graphFrameUrl(graphUrl, sourceUrl)`, `siteName(url)`
  (`lib/source/section.ts`, pure, tested in
  `scripts/dev/tests/section.test.mjs`).

## Data flow
`ensureActiveSession`, then `GET /api/materials/section?doc_id=N` (backend
checks course membership) returns the title, section number, `source_url`,
source name, chapter and the ordered chunks (`id`, `heading`, `text`,
`graph_url`, `graph_title`). Each chunk is rendered with
`MathMarkdown cite={false} notes={false}`; a sub-heading is printed when it
changes. Chunks whose id is in `c` get `.section-viewer__chunk--cited`, and the
page lands on the first of them. A chunk with a graph shows the graph itself:
the textbook's own graph page in an `<iframe>`, placed where the stored text
names it (`splitAtGraph` cuts the text at the "Interactive graph: <title>."
line), with a one-line caption under it.

"Open original page" is a real link to `source_url` with a text fragment
(`#:~:text=start,end`), so the browser scrolls to and highlights the same
passage on the original site. One target per cited chunk, at most three: the
chunk's first paragraph that has no formula, taken whole when short, else by
its first six and last five words.

## Invariants & gotchas
- **The cited chunks are the best-ranked ones, not proof of use.** One marker
  covers a whole section, so the backend sends the top three retrieved chunks
  of it. The legend says "closest to your question" for that reason.
- **Formula paragraphs are never targeted on the original page.** Sites that
  typeset mathematics after loading rewrite those paragraphs, and the
  browser's highlight is lost. When no paragraph qualifies the link is the
  plain URL: the page opens at the top.
- A text fragment is only honoured on a user-activated navigation, so the
  button is an `<a>` the reader clicks, never a scripted `window.open`.
- Ids that match no chunk (the section was re-ingested since) show a neutral
  Notice and no highlight.
- `source_url` and `graph_url` are used only when `externalSourceUrl`
  accepts them (absolute http(s)).
- **A graph is framed only from the section's own site.** `graphFrameUrl`
  requires https and the same origin as `source_url`; any other graph URL is
  shown as a plain link, never framed. The sandbox below is only safe while
  the framed origin is not Hoot's own.
- **The graph frame is third-party content.** It is `sandbox="allow-scripts
  allow-same-origin"` (its own origin, so it can fetch its spec; no top
  navigation, forms or popups), `referrerPolicy="no-referrer"`, and
  `loading="lazy"` so a section with several graphs loads only the ones
  scrolled near. It works only while the source site sends no
  `X-Frame-Options`/`frame-ancestors`; if that changes the frame is blank and
  "Open original page" in the top bar is the way to the graph. Hoot cannot size the frame to its
  content (cross-origin), hence the fixed 8:5 box that scrolls inside.
- A chunk carries one graph (`graph_url`); any further "Interactive graph:"
  line in its text stays as text.
- Styles are in `app/styles/source-viewer.css` (owned by
  `shared-ui/citation-chip`): there is no paper sheet here, so the highlighter
  is a translucent wash plus a rule and works in both themes.

## Related
`shared-ui/citation-chip` (routes the chip here), `hoot/qa-proxies`
(`/api/materials/section`), `shared-ui/math-markdown`.
