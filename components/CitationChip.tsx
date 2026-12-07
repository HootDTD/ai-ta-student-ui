"use client";

export type CitationMeta = {
  label: string;
  doc_type?: string;
  file?: string;
  page?: number | null;
  ocr_conf?: number | null;
  bbox?: number[] | null;
  thumb?: string | null;
  // The cited chunk text, at most a few per page: the source viewer finds
  // these in the PDF and highlights them. Absent on older payloads.
  excerpts?: string[] | null;
  // Source-file link keys, all optional (chips without one stay plain text):
  // structured citations from the backend carry `teacher_upload_id`
  // (stringified app.uploads.id); report review chips pass `upload_id` /
  // `doc_id` from their TopicReviewPointer.
  teacher_upload_id?: number | string | null;
  upload_id?: number | string | null;
  doc_id?: number | string | null;
};

type Props = {
  meta: CitationMeta;
  /** The superscript numeral this chip answers to, shown as its leading cell. Omit when nothing in the text points at it. */
  index?: number;
};

// Numeric-id query for GET /api/materials/file-url, or null when the chip
// has no resolvable source file (older payloads, non-numeric chunk-id
// fallbacks in review pointers).
function sourceQuery(meta: CitationMeta): string | null {
  const uploadId = meta.upload_id ?? meta.teacher_upload_id;
  if (uploadId != null && `${uploadId}`.trim() !== '' && Number.isFinite(Number(uploadId))) {
    return `upload_id=${Number(uploadId)}`;
  }
  if (meta.doc_id != null && `${meta.doc_id}`.trim() !== '' && Number.isFinite(Number(meta.doc_id))) {
    return `doc_id=${Number(meta.doc_id)}`;
  }
  return null;
}

/** The `/source` viewer URL: id and page in the query, the excerpts and title in the hash (never sent to a server). */
function viewerHref(query: string, meta: CitationMeta, label: string): string {
  const page = typeof meta.page === 'number' ? `&page=${meta.page}` : '';
  const hash = new URLSearchParams();
  const excerpts = (meta.excerpts ?? []).filter((x) => typeof x === 'string' && x.trim() !== '');
  if (excerpts.length) hash.set('q', JSON.stringify(excerpts));
  hash.set('t', meta.file && !/\.pdf$/i.test(meta.file) ? meta.file : label);
  return `/source?${query}${page}#${hash.toString()}`;
}

/** One boxed source chip, an `<li>` of a `.sources` list: mono capitals in a ruled box. When the source resolves it is a
 *  link to the `/source` viewer, which opens the cited page with the passage highlighted. */
export function CitationChip({ meta, index }: Props) {
  const label = meta.label.trim().replace(/^\[(.*)\]$/, '$1');   // the box is the bracket
  const query = sourceQuery(meta);

  const body = (
    <>
      {index != null && <span className="citation-chip__num">{index}</span>}
      <span className="citation-chip__text">{label}</span>
    </>
  );

  return (
    <li className="citation-chip">
      {query ? (
        <a className="citation-chip__label citation-chip__label--link" href={viewerHref(query, meta, label)} target="_blank" rel="noopener">
          {body}
        </a>
      ) : (
        <span className="citation-chip__label">{body}</span>
      )}
    </li>
  );
}
