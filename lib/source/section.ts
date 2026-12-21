// Pure helpers for the /source/section viewer. Import-free so the tests can
// load them under plain Node.

/** The cited chunk ids from the viewer URL's hash (`c=12,13`): positive integers, first appearance kept. */
export function citedChunkIds(raw: string | null | undefined): number[] {
  const ids: number[] = [];
  for (const part of (raw ?? "").split(",")) {
    const n = Number(part.trim());
    if (part.trim() && Number.isInteger(n) && n > 0 && !ids.includes(n)) ids.push(n);
  }
  return ids;
}

/** The stored text names a graph where it stood ("Interactive graph: <title>."). Split there so the graph itself
 *  can take that line's place; with no such line the graph follows the text. */
export function splitAtGraph(text: string, title: string | null | undefined): [string, string] {
  const lines = text.split("\n");
  const named = title ? lines.findIndex((l) => l.trim() === `Interactive graph: ${title}.`) : -1;
  const at = named >= 0 ? named : lines.findIndex((l) => /^Interactive graph: /.test(l.trim()));
  if (at < 0) return [text, ""];
  return [lines.slice(0, at).join("\n").trim(), lines.slice(at + 1).join("\n").trim()];
}

function parsed(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

/** The URL a graph may be framed from, or null. A frame runs the other site's scripts inside a Hoot page, so it is
 *  only ever the section's own site, over https: a graph link that points anywhere else is shown as a link. */
export function graphFrameUrl(graphUrl: unknown, sourceUrl: unknown): string | null {
  const graph = parsed(graphUrl);
  const source = parsed(sourceUrl);
  if (!graph || !source) return null;
  if (graph.protocol !== "https:" || graph.origin !== source.origin) return null;
  return graph.href;
}

/** The site's name for display ("econgraphs.org"), or null when the URL does not parse. */
export function siteName(url: unknown): string | null {
  const u = parsed(url);
  return u && u.hostname ? u.hostname.replace(/^www\./, "") : null;
}
