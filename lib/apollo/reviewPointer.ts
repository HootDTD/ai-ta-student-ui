// Pure mapping from an Apollo review pointer (INTERACTION3, the "Where to
// review" row of the report) to the props of a citation chip. Only type
// imports, which Node erases, so the tests can run it directly
// (`node --test scripts/dev/tests/`).
import type { CitationMeta } from "../../components/CitationChip";
import type { TopicReviewPointer } from "./api";

/** Review pointers render as the same citation chips the Hoot answering engine uses ("[YOUNG ET AL. 2020, P. 3]").
 *  Labels arrive marker-shaped with the page usually already inside, so the page is appended only when the label does
 *  not carry it. A web-textbook section has no page and no stored PDF: its label is "[Title, §8.2]" and the pointer
 *  carries the section's link, number and cited passages, which make the chip open Hoot's section view, not the PDF
 *  viewer (which has no file to show for it). */
export function reviewChipMeta(r: TopicReviewPointer): CitationMeta {
  const bare = r.label.replace(/^\[/, "").replace(/\]$/, "");
  const label =
    typeof r.page === "number" && !bare.includes(`p. ${r.page}`)
      ? `[${bare}, p. ${r.page}]`
      : `[${bare}]`;
  return {
    label,
    doc_type: "Course material",
    file: bare,
    page: r.page,
    // Source-link keys: upload_id when the backend stored the source PDF, doc_id as the chip's fallback; either makes
    // the chip clickable. For a web section doc_id is the document the section view opens.
    upload_id: r.upload_id ?? null,
    doc_id: r.doc_id,
    // Null / empty for every source that is not a web section, and absent on backends that predate web sources:
    // the chip then behaves exactly as before.
    source_url: r.source_url ?? null,
    section: r.section ?? null,
    chunk_ids: Array.isArray(r.chunk_ids) ? r.chunk_ids : [],
  };
}
