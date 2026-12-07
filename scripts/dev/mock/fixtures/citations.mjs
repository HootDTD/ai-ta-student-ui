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
  excerpt,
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
    // The cited chunk text; the /source viewer highlights it on the page.
    excerpts: excerpt ? [excerpt] : [],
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
    excerpt:
      "Integration by parts turns the integral of a product into a simpler integral. Choose u so that its derivative du is simpler than u itself, and let dv be the rest of the integrand.",
  }),
  calcText263: makeCitation({
    title: "Calculus Volume 2",
    file: "calculus-volume-2.pdf",
    page: 263,
    upload: 501,
    excerpt:
      "The integration by parts formula states that the integral of u dv equals u v minus the integral of v du. It follows directly from the product rule for derivatives.",
  }),
  calcText512: makeCitation({
    title: "Calculus Volume 2",
    file: "calculus-volume-2.pdf",
    page: 512,
    upload: 501,
    excerpt:
      "The ratio test compares successive terms of a series. If the limit of the absolute value of the ratio is less than one, the series converges absolutely.",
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
    excerpt:
      "Bernoulli's equation states that pressure plus one half rho v squared plus rho g h stays constant along a streamline in steady, inviscid flow.",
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
    excerpt:
      "Set u equal to x and dv equal to e to the x dx, so du equals dx and v equals e to the x.",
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
    excerpt:
      "Trapezoidal rule: the integral from a to b of f is approximately h over two times the sum of the end values plus twice the interior values.",
  }),
  seriesSlides: makeCitation({
    title: "Week_9_Series_Tests",
    doc_type: "Slides",
    file: "Week_9_Series_Tests.pdf",
    page: 11,
    week: 9,
    upload: 506,
    excerpt:
      "The alternating series test: if the terms decrease in absolute value and tend to zero, the alternating series converges.",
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
    excerpt:
      "The balloon is at rest, so the net force acting on it is zero. The buoyant force equals the weight of the air the balloon displaces.",
  }),
  fluidsSlides: makeCitation({
    title: "L05_Bernoulli_and_continuity",
    doc_type: "Slides",
    file: "L05_Bernoulli_and_continuity.pdf",
    page: 9,
    week: 5,
    upload: 512,
    excerpt:
      "Continuity requires that A1 v1 equals A2 v2 for an incompressible fluid, so the speed rises where the pipe narrows.",
  }),

  // --- Macroeconomics (class 103) ------------------------------------------
  macroText: makeCitation({
    title: "Principles of Macroeconomics",
    file: "principles-of-macroeconomics-3e.pdf",
    page: 148,
    upload: 521,
    excerpt:
      "Net national product equals gross national product minus depreciation, the value of capital used up during the year.",
  }),
  macroSlides: makeCitation({
    title: "Week 2 - Measuring GDP",
    doc_type: "Slides",
    file: "week-02-measuring-gdp.pdf",
    page: 14,
    week: 2,
    upload: 522,
    excerpt:
      "GDP measures the market value of all final goods and services produced within a country in a given year.",
  }),
};

// --- Source PDFs ------------------------------------------------------------
// GET /__mock/sample.pdf?upload_id=N serves materialPdf(N): one page per page
// up to the highest page any fixture cites from that upload, with each
// fixture's excerpt typeset on its page, so the /source viewer has a real
// passage to find. calcText512's excerpt sits one page late (p. 513) to
// exercise the viewer's neighbour-page search.

const FILLER =
  "This page continues the section. The worked examples and exercises that follow build on the definitions above, and the net result of each step is stated at the end of the example.";
const MOVED = { calcText512: 1 };

function wrap(text, width = 88) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && (line + " " + word).length > width) { lines.push(line); line = word; }
    else line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

const pdfText = (s) => s.replace(/[^\x20-\x7e]/g, "?").replace(/[()\\]/g, (c) => "\\" + c);

export function materialPdf(uploadId) {
  const cited = Object.entries(CIT).filter(([, c]) => c.teacher_upload_id === String(uploadId));
  const title = cited[0]?.[1].file?.replace(/\.pdf$/, "") || "Hoot mock course material";
  const onPage = new Map();
  for (const [key, c] of cited) {
    if (!c.page || !c.excerpts.length) continue;
    const p = c.page + (MOVED[key] || 0);
    onPage.set(p, [...(onPage.get(p) || []), c.excerpts[0]]);
  }
  const count = Math.max(1, ...onPage.keys(), ...cited.map(([, c]) => c.page || 1));

  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids = [];
  for (let n = 1; n <= count; n++) {
    const paras = [FILLER, ...(onPage.get(n) || []), FILLER];
    let y = 690;
    let ops = `BT /F1 16 Tf 72 730 Td (${pdfText(`${title} - page ${n}`)}) Tj ET`;
    for (const para of paras) {
      for (const line of wrap(para)) { ops += `\nBT /F1 11 Tf 72 ${y} Td (${pdfText(line)}) Tj ET`; y -= 15; }
      y -= 12;
    }
    const pageObj = objects.length + 1;
    kids.push(`${pageObj} 0 R`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageObj + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    objects.push(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${count} >>`;

  let body = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
