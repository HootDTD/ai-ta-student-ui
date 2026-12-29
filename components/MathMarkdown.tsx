"use client";

import { createContext, memo, useContext, useEffect, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import type { Element, Root } from "hast";
import type { VFile } from "vfile";
import { upgradeAuthored } from "../lib/text/asciiMath";
import { CITATION_LOCATOR, citationLabel, citationNumber, placeNote } from "../lib/text/citations";
import { tokenize, literalMarkdown, mathMarkdown } from "../lib/text/preprocess";

type Kind = "model" | "inline" | "plain" | "authored";
const Notes = createContext<{ labels: string[]; prefix: string }>({ labels: [], prefix: "" });

// The browser may open the note lines away from its number or past the window's edge.
function placeByNumber(note: HTMLSpanElement | null) {
  const button = note?.previousElementSibling;
  if (!note || !button) return;
  const glyph = document.createRange();
  glyph.selectNodeContents(button);
  const number = glyph.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  if (!placeNote(note.getBoundingClientRect(), number, clientWidth, clientHeight)) return;
  // Measured again from the corner, where nothing squeezes it; the corner also gives the origin of `left` and `top`.
  note.style.left = note.style.top = "0px";
  const free = note.getBoundingClientRect();
  const place = placeNote(free, number, clientWidth, clientHeight)!;
  note.style.left = `${place.left - free.left}px`;
  note.style.top = `${place.top - free.top}px`;
}

function Citation({ label, number }: { label: string; number: number }) {
  const [open, setOpen] = useState(false);
  // U+2060 word joiners: a <button> is an atomic inline, so without them the line may break
  // between the word and the numeral, or between the numeral and the following period.
  return <>{"\u2060"}<sup className="cite"><button type="button" aria-label={`Source ${number}: ${label}`} aria-expanded={open}
    onClick={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
    onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>{number}</button>
    {open && <span className="popover" ref={placeByNumber}>{label}</span>}</sup>{"\u2060"}</>;
}

function Display({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setScrolls(el.scrollWidth > el.clientWidth));
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [children]);
  return <span ref={ref} className="katex-display" tabIndex={scrolls ? 0 : undefined} role={scrolls ? "math" : undefined}>{children}</span>;
}

function nodeText(node?: Element): string {
  return node?.children.map(c => c.type === "text" ? c.value : c.type === "element" ? nodeText(c) : "").join("") ?? "";
}

// rehype-katex retries parse failures with throwOnError:false. Replace the
// complete failed expression, including unsupported macros inside valid math.
function safeKatex() {
  const render = rehypeKatex({ strict: "ignore" });
  return (tree: Root, file: VFile) => {
    function visit(parent: Root | Element) {
      parent.children.forEach((child, index) => {
        if (child.type !== "element") return;
        const classes = child.properties.className;
        const math = Array.isArray(classes) && classes.some(c => c === "math-inline" || c === "math-display");
        const fenced = child.tagName === "pre" && child.children.some(c => c.type === "element" && String(c.properties.className).includes("language-math"));
        if (!math && !fenced) { visit(child); return; }
        const fragment: Root = { type: "root", children: [child] };
        const count = file.messages.length;
        render(fragment, file);
        parent.children[index] = file.messages.length === count ? fragment.children[0] as Element : {
          type: "element", tagName: "code", properties: { className: ["math-literal"] },
          children: [{ type: "text", value: nodeText(child).trimEnd() }]
        };
      });
    }
    visit(tree);
  };
}

const components: Components = {
  h2: ({ node, children }) => <h2 data-section={nodeText(node).toLowerCase().trim().replace(/\W+/g, "-")}>{children}</h2>,
  a: function Link({ href, children }) {
    const { labels, prefix } = useContext(Notes);
    if (prefix && href?.startsWith(prefix)) {
      const n = Number(href.slice(prefix.length));
      if (labels[n-1]) return <Citation label={labels[n-1]} number={n}/>;
    }
    return <a href={href || undefined} target="_blank" rel="noreferrer">{children}</a>;
  },
  table: ({children}) => <div className="prose-table" role="region" tabIndex={0} aria-label="Table"><table>{children}</table></div>,
  pre: ({node, children}) => {
    const code = node?.children.find(c => c.type === "element");
    const lang = String(code?.properties.className ?? "").match(/language-([\w+-]+)/)?.[1];
    return <pre data-lang={lang}>{children}</pre>;
  },
  span: ({node, ...props}) => {
    void node;
    return props.className === "katex-display" ? <Display>{props.children}</Display> : <span {...props}/>;
  },
};
function InlineBlock({children}: {children?: React.ReactNode}) { return <>{children}{" "}</>; }
const inlineComponents: Components = {...components};
for (const tag of ["p","h1","h2","h3","h4","h5","h6","pre","blockquote","ul","ol","li","table","thead","tbody","tr","th","td","hr","section","div"] as const) {
  Object.assign(inlineComponents, { [tag]: InlineBlock });
}
const remarkPlugins = [remarkMath, remarkGfm];
const rehypePlugins = [safeKatex];

export function normalizeMath(source: string, inline = false, streaming = false, labels: string[] = [], prefix = "") {
  const pieces = tokenize(source, true, streaming);
  let out = "";
  for (const [index, p] of pieces.entries()) {
    if (p.type === "bracket") {
      const label = citationLabel(p.value);
      if (label && prefix) out = out.replace(/(\S)[ \t]+$/, "$1") + `[${citationNumber(labels,label)}](${prefix}${labels.indexOf(label)+1})`;
      else out += p.value;
    } else if (p.type === "pending") continue;
    else if (p.type === "literal") out += literalMarkdown(p.value);
    else if (p.type === "inline" || p.type === "display") {
      const left = out.split("\n").pop() ?? "";
      const right = pieces[index+1]?.value.split("\n")[0] ?? "";
      const alone = !left.trim() && !right.trim();
      const list = /^(\s*)(?:\d+[.)]|[-+*])\s+$/.test(left);
      if (!inline && (alone || p.type === "display")) {
        const indent = list ? " ".repeat(left.length) : left.match(/^ */)![0];
        const block = "$$\n" + p.value + "\n$$";
        out += list ? block.replace(/\n/g, "\n" + indent) + "\n" : "\n\n" + block.replace(/^/gm, indent) + "\n\n";
      } else {
        // Two equations written back to back would run their dollars together.
        if (pieces[index-1]?.type === "inline") out += " ";
        out += mathMarkdown(p, inline);
      }
    } else out += p.value;
  }
  return out;
}

const CITATION_TRAILER = new RegExp(String.raw`(?:^|\n+)Citations:\s*(?:\[[^\]\n]+,\s*${CITATION_LOCATOR}\][,;\s]*)+$`, "i");

/** The distinct citation labels of a `kind="model"` text, in superscript-numeral order. */
export function citationLabels(text: string): string[] {
  const labels: string[] = [];
  for (const p of tokenize(text.replace(CITATION_TRAILER, ""), true, false)) {
    const label = p.type === "bracket" ? citationLabel(p.value) : null;
    if (label) citationNumber(labels, label);
  }
  return labels;
}

/** `notes={false}` suppresses the built-in `.sources` list when the caller renders its own (components/chat/SourceNotes).
 *  `cite={false}` leaves bracket citations and a trailing "Citations:" block as literal text (documents that quote
 *  student prompts, e.g. the AI-use report, must not have their brackets rewritten). */
function MathMarkdown({ children, kind = "model", streaming = false, notes = true, cite = true }: { children: string; kind?: Kind; streaming?: boolean; notes?: boolean; cite?: boolean }) {
  if (kind === "plain" || kind === "authored") {
    const source = kind === "authored" ? upgradeAuthored(children) : children;
    // A displayed equation is a block with its own margins: the blank lines an author leaves around it would add
    // an empty line on each side.
    const pieces = tokenize(source, false, streaming);
    const beside = (i: number, text: string) => {
      const after = pieces[i - 1]?.type === "display" ? text.replace(/^\s*\n/, "") : text;
      return pieces[i + 1]?.type === "display" ? after.replace(/\n\s*$/, "") : after;
    };
    return <span className="plain">{pieces.map((p,i) =>
      p.type === "inline" || p.type === "display"
        ? <ReactMarkdown key={i} components={{...components, p: ({children}) => <>{children}</>}} remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins}>{mathMarkdown(p)}</ReactMarkdown>
        : p.type === "pending" ? null : kind === "authored" && p.value === "\\$" ? "$" : beside(i, p.value))}</span>;
  }
  let prefix = cite ? "#hoot-source-" : "";
  while (prefix && children.includes(prefix)) prefix += "-";
  const labels: string[] = [];
  const cited = cite ? children.replace(CITATION_TRAILER, "") : children;
  const source = kind === "inline" ? upgradeAuthored(cited) : cited;   // feedback lines: one sentence, may carry ASCII maths
  const content = normalizeMath(source, kind === "inline", streaming, labels, prefix);
  const body = <Notes.Provider value={{labels,prefix}}><ReactMarkdown skipHtml components={kind === "inline" ? inlineComponents : components}
    remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins}>{content}</ReactMarkdown></Notes.Provider>;
  return kind === "inline" ? <span className="prose-inline">{body}</span> : <div className="prose">{body}
    {notes && !!labels.length && !streaming && <section className="sources"><div className="t-label">Sources</div><ol>{labels.map((l, i) =>
      <li key={l} className="citation-chip"><span className="citation-chip__label"><span className="citation-chip__num">{i + 1}</span><span className="citation-chip__text">{l}</span></span></li>)}</ol></section>}</div>;
}
export default memo(MathMarkdown);
