// Citation fixtures, in the exact structured shape the backend serves
// (ai-ta-backend/citations/formatter.py::build_citation_info / format_citations)
// and the student UI reads as `CitationMeta` (components/CitationChip.tsx).
//
// Label rules copied from the formatter:
//   - title is cut to 30 characters,
//   - Notes / Slides with a week:  [<title>, Week N, p. P]
//   - known title, unknown page:   [<title>]
//   - everything else:             [<title>, p. P]
//
// `teacher_upload_id` is what makes a chip clickable (it feeds
// GET /materials/file-url). Upload 599 is the one id that 404s there.

function label({ title, doc_type, page, week }) {
  const name = title ? title.slice(0, 30) : doc_type;
  if (title && page == null) return `[${name}]`;
  if ((doc_type === "Notes" || doc_type === "Slides") && week != null) {
    return `[${name}, Week ${week}, p. ${page}]`;
  }
  return `[${name}, p. ${page}]`;
}

export function makeCitation({
  title,
  doc_type = "Textbook",
  file,
  page = null,
  week = null,
  upload = null,
  ocr_conf = null,
  ocr_provider = null,
  thumb,
}) {
  const out = {
    doc_type,
    file,
    page,
    bbox: null,
    ocr_conf,
    ocr_provider,
    teacher_upload_id: upload == null ? null : String(upload),
    week,
    page_asset: null,
    raw_latex: null,
    verified: true,
    label: label({ title, doc_type, page, week }),
  };
  // `thumb` is read by the chip but never sent by the real backend today.
  // Only one fixture carries it, so the preview-image path can be looked at.
  if (thumb) out.thumb = thumb;
  return out;
}

const THUMB_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="288" height="180" viewBox="0 0 288 180">' +
      '<rect width="288" height="180" fill="#fbf6ea"/>' +
      '<rect x="18" y="18" width="252" height="10" fill="#c9bba1"/>' +
      '<rect x="18" y="40" width="200" height="6" fill="#c9bba1"/>' +
      '<rect x="18" y="54" width="230" height="6" fill="#c9bba1"/>' +
      '<rect x="18" y="68" width="170" height="6" fill="#c9bba1"/>' +
      '<rect x="60" y="92" width="168" height="34" fill="#e4d9c3"/>' +
      '<rect x="18" y="140" width="220" height="6" fill="#c9bba1"/>' +
      '<rect x="18" y="154" width="140" height="6" fill="#c9bba1"/>' +
      "</svg>",
  );

// --- Calculus II (class 101) ------------------------------------------------

export const CIT = {
  calcText261: makeCitation({
    title: "Calculus Volume 2",
    file: "calculus-volume-2.pdf",
    page: 261,
    upload: 501,
  }),
  calcText263: makeCitation({
    title: "Calculus Volume 2",
    file: "calculus-volume-2.pdf",
    page: 263,
    upload: 501,
  }),
  calcText512: makeCitation({
    title: "Calculus Volume 2",
    file: "calculus-volume-2.pdf",
    page: 512,
    upload: 501,
  }),
  // Title contains underscores: the marker "[Week_3_Slides, Week 3, p. 4]"
  // is the one the old bracket-math heuristic typeset as a formula.
  week3Slides: makeCitation({
    title: "Week_3_Slides",
    doc_type: "Slides",
    file: "Week_3_Slides.pdf",
    page: 4,
    week: 3,
    upload: 502,
  }),
  // 38-character title: the label keeps only the first 30.
  lecture7Notes: makeCitation({
    title: "Lecture 7 — Integration by Parts notes",
    doc_type: "Notes",
    file: "lecture-07-integration-by-parts.pdf",
    page: 2,
    week: 4,
    upload: null,
    ocr_conf: 0.87,
    ocr_provider: "mathpix",
  }),
  hw4: makeCitation({
    title: "HW_04_solutions",
    doc_type: "Homework",
    file: "HW_04_solutions.pdf",
    page: 1,
    upload: 503,
  }),
  // Known title, unknown page -> "[Midterm 1 Review]".
  midtermReview: makeCitation({
    title: "Midterm 1 Review",
    doc_type: "Exam",
    file: "midterm-1-review.pdf",
    page: null,
    upload: 504,
  }),
  formulaSheet: makeCitation({
    title: "Formula sheet",
    doc_type: "Reference",
    file: "formula-sheet.pdf",
    page: 1,
    upload: 505,
    ocr_conf: 0.42,
    ocr_provider: "tesseract",
    thumb: THUMB_SVG,
  }),
  seriesSlides: makeCitation({
    title: "Week_9_Series_Tests",
    doc_type: "Slides",
    file: "Week_9_Series_Tests.pdf",
    page: 11,
    week: 9,
    upload: 506,
  }),
  // Clickable chip whose source file is missing (file-url answers 404).
  numericalNotes: makeCitation({
    title: "Numerical integration handout",
    doc_type: "Notes",
    file: "numerical-integration-handout.pdf",
    page: 3,
    week: 6,
    upload: 599,
    ocr_conf: 0.93,
    ocr_provider: "mathpix",
  }),

  // --- Fluid Mechanics (class 102) -----------------------------------------
  fluidsText: makeCitation({
    title: "Young et al. 2020",
    file: "young-fluid-mechanics-2020.pdf",
    page: 112,
    upload: 511,
  }),
  fluidsSlides: makeCitation({
    title: "L05_Bernoulli_and_continuity",
    doc_type: "Slides",
    file: "L05_Bernoulli_and_continuity.pdf",
    page: 9,
    week: 5,
    upload: 512,
  }),

  // --- Macroeconomics (class 103) ------------------------------------------
  macroText: makeCitation({
    title: "Principles of Macroeconomics",
    file: "principles-of-macroeconomics-3e.pdf",
    page: 148,
    upload: 521,
  }),
  macroSlides: makeCitation({
    title: "Week 2 - Measuring GDP",
    doc_type: "Slides",
    file: "week-02-measuring-gdp.pdf",
    page: 14,
    week: 2,
    upload: 522,
  }),
};
