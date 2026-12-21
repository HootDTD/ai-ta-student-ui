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

export function citationNumber(labels: string[], label: string): number {
  const existing = labels.indexOf(label);
  return existing >= 0 ? existing + 1 : labels.push(label);
}
