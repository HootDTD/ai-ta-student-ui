import { citationLabel } from "./citations";

// "pending": an unterminated math span at the tail of a streaming message. Renderers withhold it
// (display nothing) until it closes; once streaming ends it tokenizes normally, so nothing is lost.
export type Piece = { type: "text" | "protected" | "literal" | "inline" | "display" | "bracket" | "pending"; value: string };

export function tokenize(source: string, markdown = true, streaming = false): Piece[] {
  const pieces: Piece[] = [];
  let start = 0;
  let i = 0;
  function take(type: Piece["type"], end: number, value = source.slice(i, end)) {
    if (start < i) pieces.push({ type: "text", value: source.slice(start, i) });
    pieces.push({ type, value });
    start = i = end;
  }
  function close(delimiter: string, from: number) {
    let at = source.indexOf(delimiter, from);
    while (at >= 0) {
      let back = at;
      while (source[back - 1] === "\\") back--;
      if ((at - back) % 2 === 0) break;
      at = source.indexOf(delimiter, at + delimiter.length);
    }
    return at;
  }
  while (i < source.length) {
    const c = source[i];
    if (!"\\$`~[!".includes(c)) { i++; continue; }
    const tail = source.slice(i);
    if (markdown && (c === "`" || c === "~")) {
      const run = tail.match(/^`+|^~+/)![0];
      const fence = run.length >= 3 && /^ {0,3}$/.test(source.slice(source.lastIndexOf("\n", i - 1) + 1, i));
      const rest = tail.slice(run.length);
      const end = fence ? new RegExp("^ {0,3}" + c + "{" + run.length + ",}[ \\t]*$", "m").exec(rest.slice(rest.indexOf("\n") < 0 ? rest.length : rest.indexOf("\n"))) : null;
      if (fence) {
        const len = end ? run.length + rest.indexOf("\n") + end.index + end[0].length : tail.length;
        take(!end && streaming ? "literal" : "protected", i + len); continue;
      }
      if (c === "`") {
        const match = new RegExp("(?<!`)" + run + "(?!`)").exec(rest);
        if (match) { take("protected", i + 2 * run.length + match.index); continue; }
      }
      i += run.length; continue;
    }
    if (markdown && (c === "[" || c === "!")) {
      const label = /^!?\[(?:\\.|[^\[\]\n])*\]/.exec(tail)?.[0];
      if (label) {
        let end = i + label.length;
        if (source[end] === "(") {
          let depth = 1, j = end + 1;
          for (; j < source.length && depth; j++) {
            if (source[j] === "\\") j++;
            else if (source[j] === "(") depth++;
            else if (source[j] === ")") depth--;
          }
          if (!depth) end = j;
        }
        // Maths like "$p=\$3$" in a label is rewritten where it stands: the label is never split.
        // A citation marker is left as written, or it loses its source.
        const text = citationLabel(label) === null && /(?<!\\)\$.*\\\$/.test(label) ? rewriteLabel(label) : label;
        take(end === i + label.length ? "bracket" : "protected", end, text + source.slice(i + label.length, end)); continue;
      }
      // An unclosed bracket (citation marker still arriving) at the tail of a stream.
      if (streaming && /^!?\[[^\]\n]*$/.test(tail)) { take("pending", source.length); continue; }
    }
    const env = markdown && /^\\begin\{(aligned?|align|cases|gathered?|[pbv]?matrix)\}/.exec(tail);
    const opener = env ? env[0] : /^(?:\$\$|\$|\\\[|\\\()/.exec(tail)?.[0];
    if (!opener) {
      // A trailing "\" or partial "\begin{env" may still open math: withhold it while streaming.
      if (streaming && markdown && /^\\(?:b(?:e(?:g(?:i(?:n(?:\{[a-z]*)?)?)?)?)?)?$/.test(tail)) { take("pending", source.length); continue; }
      if (c === "\\" && source[i+1]) { take("protected", i+2); continue; }
      i++; continue;
    }
    const closer = env ? "\\end{" + env[1] + "}" : opener === "\\[" ? "\\]" : opener === "\\(" ? "\\)" : opener;
    const end = close(closer, i + opener.length);
    const body = source.slice(i + opener.length, end < 0 ? undefined : end);
    if (opener === "$" && (/^\s/.test(body) || body.includes("\n") || /^\d/.test(body) && (end < 0 || /[\w$]/.test(source[end+1] ?? "") || /\s$/.test(body)))) {
      take("literal", i+1); continue;
    }
    if (end < 0 && streaming) { take("pending", source.length); continue; }
    if (end < 0 || !body.trim()) { take("literal", i + opener.length); continue; }
    const display = env || opener === "$$" || opener === "\\[";
    const value = env ? source.slice(i,end + closer.length).replace(/\{align\}/g,"{aligned}").replace(/\{gather\}/g,"{gathered}") : body.trim();
    take(display ? "display" : "inline", end + closer.length, value);
  }
  if (start < source.length) pieces.push({type:"text", value:source.slice(start)});
  return pieces;
}

function rewriteLabel(label: string): string {
  const open = label.indexOf("[") + 1;
  const pieces = tokenize(label.slice(open, -1));
  const isMath = (p?: Piece) => p?.type === "inline" || p?.type === "display";
  return label.slice(0, open) + pieces.map((p, n) =>
    // Two equations written back to back would run their dollars together.
    isMath(p) ? (isMath(pieces[n-1]) ? " " : "") + mathMarkdown(p, true)
      : p.type === "literal" ? literalMarkdown(p.value) : p.value).join("") + "]";
}

// Numeric entities remain text through Markdown parsing, including raw HTML.
export function literalMarkdown(value: string): string {
  return value.replace(/[^\p{L}\p{N} ]/gu, c => "&#" + c.codePointAt(0) + ";");
}

export function mathMarkdown(piece: Piece, inline = false): string {
  if (piece.type === "display" && !inline) return "\n\n$$\n" + piece.value + "\n$$\n\n";
  const value = piece.value.replace(/\s*\n\s*/g, " ");
  // remark-math knows no escapes, so the "$" of "\$" would close a "$" span. A "$$" span may hold
  // single dollars, and its one space of padding is stripped.
  return value.includes("$") ? "$$ " + value + " $$" : "$" + value + "$";
}
