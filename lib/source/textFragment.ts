// Links that make the browser scroll to, and highlight, a passage on someone
// else's page: the URL "text fragment" (`#:~:text=start,end`). Import-free so
// the tests can load it under plain Node.
//
// What a browser can find is limited to text that is in the page as served.
// Pages that typeset mathematics after loading rewrite every paragraph that
// holds a formula, so only formula-free paragraphs are ever targeted. When a
// passage has none, the link is the plain URL: the page still opens, at the top.

export type FragmentTarget = { start: string; end?: string };

const MIN_WORDS = 6;          // shorter runs match too many places on a page
const WHOLE_MAX_WORDS = 10;   // up to here the paragraph itself is the target
const START_WORDS = 6;
const END_WORDS = 5;
const MAX_TARGETS = 3;

const hasMath = (s: string) => /[$\\]/.test(s);

/** The paragraphs of a stored passage: blank-line separated, with each list item on its own. */
function paragraphs(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*-\s+/.test(l) || !l.trim())) {
      for (const l of lines) if (l.trim()) out.push(l.replace(/^\s*-\s+/, ""));
    } else out.push(block);
  }
  return out.map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** One target per passage: its first formula-free paragraph of real length. */
export function fragmentTargets(passages: string[], max = MAX_TARGETS): FragmentTarget[] {
  const targets: FragmentTarget[] = [];
  for (const passage of passages) {
    if (targets.length >= max) break;
    const para = paragraphs(passage).find((p) =>
      !hasMath(p) && !/^Interactive graph:/i.test(p) && p.split(" ").length >= MIN_WORDS);
    if (!para) continue;
    const words = para.split(" ");
    const target: FragmentTarget = words.length <= WHOLE_MAX_WORDS
      ? { start: para }
      : { start: words.slice(0, START_WORDS).join(" "), end: words.slice(-END_WORDS).join(" ") };
    if (!targets.some((t) => t.start === target.start && t.end === target.end)) targets.push(target);
  }
  return targets;
}

// `-` separates a directive's prefix/suffix and `,` its start/end, so both are
// escaped inside a term; encodeURIComponent leaves `-` alone.
const term = (s: string) => encodeURIComponent(s).replace(/-/g, "%2D");

/** `url` with a text-fragment directive for the passages, or `url` unchanged when none can be targeted. */
export function withTextFragment(url: string, passages: string[]): string {
  let directives: string;
  try {
    const targets = fragmentTargets(passages);
    if (!targets.length) return url;
    directives = targets.map((t) => "text=" + term(t.start) + (t.end ? "," + term(t.end) : "")).join("&");
  } catch {
    return url;   // text that cannot be percent-encoded (a lone surrogate): the plain link still works
  }
  const hash = url.indexOf("#");
  const base = hash < 0 ? url : url.slice(0, hash);
  const fragment = hash < 0 ? "" : url.slice(hash + 1).split(":~:")[0];
  return `${base}#${fragment}:~:${directives}`;
}
