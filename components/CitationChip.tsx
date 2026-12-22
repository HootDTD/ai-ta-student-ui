"use client";

import { externalSourceUrl } from "../lib/text/citations";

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
  // `doc_id` from their TopicReviewPointer (plus the web fields below for a
  // web-textbook section).
  teacher_upload_id?: number | string | null;
  upload_id?: number | string | null;
  doc_id?: number | string | null;
  // Web-sourced material (no PDF): the section's own page and its printed
  // number ("8.2"). With a `doc_id` the chip opens Hoot's section view, which
  // marks `chunk_ids` (the stored passages the answer drew on) and links on to
  // the original page; without one it links straight to `source_url`.
  source_url?: string | null;
  section?: string | null;
  chunk_ids?: number[] | null;
};

type Props = {
  meta: CitationMeta;
  /** The superscript numeral this chip answers to, shown as its leading cell. Omit when nothing in the text points at it. */
  index?: number;
};

const numericId = (value: number | string | null | undefined): number | null =>
  value != null && `${value}`.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

/** The `/source/section` viewer URL for a web section: the document in the query, the cited chunk ids and title in
 *  the hash (never sent to a server). */
function sectionHref(docId: number, meta: CitationMeta, label: string): string {
  const hash = new URLSearchParams();
  const ids = (meta.chunk_ids ?? []).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length) hash.set('c', ids.join(','));
  hash.set('t', label);
  return `/source/section?doc_id=${docId}#${hash.toString()}`;
}

/** Where a chip leads, or null for a plain label. An uploaded file always wins; a web section opens Hoot's section
 *  view when the document is known, and the original page otherwise. `external` marks a link that leaves Hoot. */
function chipLink(meta: CitationMeta, label: string): { href: string; external: boolean } | null {
  const uploadId = numericId(meta.upload_id ?? meta.teacher_upload_id);
  if (uploadId != null) return { href: viewerHref(`upload_id=${uploadId}`, meta, label), external: false };
  const docId = numericId(meta.doc_id);
  const web = externalSourceUrl(meta.source_url);
  // A web section has no file to sign, so the PDF viewer would dead-end. The section view needs only the document
  // id and checks URLs itself, so it is the target even when this page's URL is one the chip would not link.
  const isWeb = web != null || !!`${meta.section ?? ''}`.trim() || !!`${meta.source_url ?? ''}`.trim();
  if (isWeb && docId != null) return { href: sectionHref(docId, meta, label), external: false };
  // Numeric-id query for GET /api/materials/file-url (review pointers).
  if (docId != null) return { href: viewerHref(`doc_id=${docId}`, meta, label), external: false };
  return web ? { href: web, external: true } : null;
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
 *  link to the `/source` viewer, which opens the cited page with the passage highlighted. A web source has no PDF:
 *  its chip opens `/source/section`, the stored section with the cited passages marked. */
export function CitationChip({ meta, index }: Props) {
  const label = meta.label.trim().replace(/^\[(.*)\]$/, '$1');   // the box is the bracket
  const link = chipLink(meta, label);

  const body = (
    <>
      {index != null && <span className="citation-chip__num">{index}</span>}
      <span className="citation-chip__text">{label}</span>
    </>
  );

  return (
    <li className="citation-chip">
      {link ? (
        <a className="citation-chip__label citation-chip__label--link" href={link.href} target="_blank" rel={link.external ? "noopener noreferrer" : "noopener"}>
          {body}
        </a>
      ) : (
        <span className="citation-chip__label">{body}</span>
      )}
    </li>
  );
}
