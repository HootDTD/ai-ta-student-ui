// A problem statement split into text runs and its GFM tables, which the authored
// renderer would show as raw pipe rows. No imports, so node tests can load it.

export type ProblemBlock =
  | { kind: "text"; text: string }
  | { kind: "table"; head: string[]; align: Array<"left" | "center" | "right" | undefined>; rows: string[][] };

// Escapes and maths spans are taken whole so their pipes are not cell boundaries. A closing `$` may not
// follow a space or precede a digit, so two prices in one row do not read as maths.
const TOKEN = /\\[^]|\$\$[^]*?\$\$|\$(?![\s$])(?:\\[^]|[^$\\])*?(?<!\s)\$(?!\d)|\||[^\\$|]+|[^]/g;
const DASHES = /^\s*\|(\s*:?-+:?\s*\|)*(\s*:?-+:?\s*)?$/;

function cells(line: string): string[] {
  const out = [""];
  for (const token of line.trim().match(TOKEN) ?? []) {
    if (token === "|") out.push("");
    else out[out.length - 1] += token === "\\|" ? "|" : token;
  }
  // The row starts with a pipe and usually ends with one; neither opens a cell.
  out.shift();
  if (out.at(-1)?.trim() === "") out.pop();
  return out.map((cell) => cell.trim());
}

function alignment(dashes: string) {
  if (dashes.endsWith(":")) return dashes.startsWith(":") ? "center" : "right";
  return dashes.startsWith(":") ? "left" : undefined;
}

export function problemBlocks(source: string): ProblemBlock[] {
  const lines = source.split("\n");
  const blocks: ProblemBlock[] = [];
  let text: string[] = [];
  const flush = () => {
    const run = text.join("\n").replace(/^\n+|\n+$/g, "");
    if (run) blocks.push({ kind: "text", text: run });
    text = [];
  };
  const isRow = (line: string | undefined) => !!line && line.trimStart().startsWith("|");
  for (let i = 0; i < lines.length; i++) {
    if (!isRow(lines[i]) || !DASHES.test(lines[i + 1] ?? "")) {
      text.push(lines[i]);
      continue;
    }
    flush();
    const head = cells(lines[i]);
    const align = cells(lines[i + 1]).map(alignment);
    const rows: string[][] = [];
    for (i += 2; isRow(lines[i]); i++) rows.push(cells(lines[i]));
    i -= 1;
    blocks.push({ kind: "table", head, align, rows });
  }
  flush();
  return blocks;
}
