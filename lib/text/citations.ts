// The locator after the comma: a page ("p. 12", "p. 12-14") or, for sources
// that have no pages (web textbooks), a section number ("§8.2", "§A.1").
// Exported as a source string so the "Citations:" trailer uses the same grammar.
export const CITATION_LOCATOR = String.raw`(?:p\.\s*\d+(?:[-–]\d+)?|§\s*[A-Za-z0-9]+(?:[.\-–][A-Za-z0-9]+)*)`;
const CITATION_MARKER = new RegExp(String.raw`^\[([^\[\]\n]+?,\s*${CITATION_LOCATOR})\]$`, "i");

export function citationLabel(marker: string): string | null {
  return CITATION_MARKER.exec(marker)?.[1] ?? null;
}

/** An absolute http(s) URL that parses, or null: the only links a citation may open directly. */
export function externalSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!/^https?:\/\/[^\s<>"]+$/i.test(url)) return null;
  try {
    return new URL(url).hostname ? url : null;
  } catch {
    return null;
  }
}

/** How far to move a box spanning `left` to `right` so a window `width` wide does not cut it; 0 if it fits. */
export function shiftIntoWindow(left: number, right: number, width: number, gutter = 8): number {
  if (left >= 0 && right <= width) return 0;
  return Math.max(gutter - left, Math.min(0, width - gutter - right));
}

type Box = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

/** Where to put a citation's note, given where it opened and where its number is, in a window `width` by `height`.
 *  Null leaves it: beside its number, uncovered, and inside the window. */
export function placeNote(note: Box, number: Box, width: number, height: number, gutter = 8): { left: number; top: number } | null {
  const beside = note.left >= number.right - 1 && note.top <= number.bottom + gutter && note.bottom >= number.top - gutter;
  // A note squeezed for lack of room ends exactly at the window's edge.
  if (beside && note.top >= 0 && note.right < width - 0.5 && note.bottom <= height) return null;
  const w = note.right - note.left, h = note.bottom - note.top;
  const below = number.bottom + 4;
  return {
    left: number.left + shiftIntoWindow(number.left, number.left + w, width, gutter),
    top: below + h <= height - gutter ? below : Math.max(gutter, number.top - 4 - h),
  };
}

export function citationNumber(labels: string[], label: string): number {
  const existing = labels.indexOf(label);
  return existing >= 0 ? existing + 1 : labels.push(label);
}
