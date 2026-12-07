// Finds a citation's excerpt text on a PDF page and returns the rectangles to
// paint over it. Pure: takes pdf.js text items (or anything shaped like them)
// and returns rectangles in PDF user space, so it runs under `node --test`.

/** The fields of a pdf.js `TextItem` this module reads. */
export type TextRun = { str: string; transform: number[]; width: number; height: number };

/** `[x1, y1, x2, y2]` in PDF user space (origin bottom-left, y up). */
export type PdfRect = [number, number, number, number];

type Token = { norm: string; item: number; start: number; end: number };

// Shingle width: a passage counts as found where runs of this many words line
// up with the excerpt. Three keeps stray matches of common phrases rare.
const SHINGLE = 3;
// Unmatched words a run may bridge (an OCR slip, a footnote mark, a ligature
// the text layer spells differently).
const GAP = 3;

const normalize = (word: string) =>
  word.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

function words(text: string): { norm: string; start: number; end: number }[] {
  const out: { norm: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    out.push({ norm: normalize(m[0]), start: m.index, end: m.index + m[0].length });
  }
  return out;
}

function pageTokens(items: TextRun[]): Token[] {
  const tokens: Token[] = [];
  items.forEach((it, item) => {
    for (const w of words(it.str)) tokens.push({ ...w, item });
  });
  return tokens;
}

/** Indexes of page tokens that belong to the passage `excerpt` names. */
function matchExcerpt(tokens: Token[], excerpt: string): Set<number> {
  const ex = words(excerpt).map(w => w.norm);
  const n = Math.min(SHINGLE, ex.length);
  const hit = new Set<number>();
  if (n === 0 || tokens.length < n) return hit;

  const shingles = new Set<string>();
  for (let i = 0; i + n <= ex.length; i++) shingles.add(ex.slice(i, i + n).join(' '));
  const marked = new Array<boolean>(tokens.length).fill(false);
  for (let i = 0; i + n <= tokens.length; i++) {
    const key = tokens.slice(i, i + n).map(t => t.norm).join(' ');
    if (shingles.has(key)) for (let k = i; k < i + n; k++) marked[k] = true;
  }

  // Group marked words into runs, bridging small gaps, and keep only runs long
  // enough to be the passage rather than a phrase it shares with the page.
  const minRun = Math.max(n, Math.min(8, Math.ceil(ex.length / 2)));
  let i = 0;
  while (i < tokens.length) {
    if (!marked[i]) { i++; continue; }
    let end = i;
    let count = 1;
    let j = i + 1;
    while (j < tokens.length && j - end <= GAP + 1) {
      if (marked[j]) { end = j; count++; }
      j++;
    }
    if (count >= minRun) for (let k = i; k <= end; k++) hit.add(k);
    i = end + 1;
  }
  return hit;
}

/** Rectangle of characters `[start, end)` of one text item, or null for rotated text. */
function runRect(it: TextRun, start: number, end: number): PdfRect | null {
  const [a, b, c, d, e, f] = it.transform;
  if (Math.abs(b) > 1e-3 || Math.abs(c) > 1e-3 || a <= 0) return null;
  const size = Math.abs(d) || it.height;
  const len = it.str.length || 1;
  // Characters are spread evenly over the item's width: exact for monospace,
  // within a letter or two for proportional faces.
  const x1 = e + (it.width * start) / len;
  const x2 = e + (it.width * end) / len;
  return [x1, f - size * 0.22, x2, f + size * 0.88];
}

/** Joins rectangles that sit on one line and touch, so the paint never doubles up. */
function mergeRects(rects: PdfRect[]): PdfRect[] {
  const sorted = [...rects].sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  const out: PdfRect[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const h = r[3] - r[1];
    if (last && Math.abs(last[1] - r[1]) < h * 0.4 && r[0] - last[2] < h * 0.6) {
      last[0] = Math.min(last[0], r[0]);
      last[1] = Math.min(last[1], r[1]);
      last[2] = Math.max(last[2], r[2]);
      last[3] = Math.max(last[3], r[3]);
    } else {
      out.push([...r]);
    }
  }
  return out;
}

/** Rectangles covering every excerpt found on the page; empty when none is. */
export function highlightRects(items: TextRun[], excerpts: string[]): PdfRect[] {
  const tokens = pageTokens(items);
  const hit = new Set<number>();
  for (const ex of excerpts) for (const k of matchExcerpt(tokens, ex)) hit.add(k);
  if (hit.size === 0) return [];

  // Contiguous hit words inside one item become one character range, so the
  // spaces between them are painted too.
  const rects: PdfRect[] = [];
  const order = [...hit].sort((p, q) => p - q);
  let first = order[0];
  let prev = order[0];
  const flush = () => {
    const r = runRect(items[tokens[first].item], tokens[first].start, tokens[prev].end);
    if (r) rects.push(r);
  };
  for (const k of order.slice(1)) {
    if (k === prev + 1 && tokens[k].item === tokens[prev].item) { prev = k; continue; }
    flush();
    first = prev = k;
  }
  flush();
  return mergeRects(rects);
}
