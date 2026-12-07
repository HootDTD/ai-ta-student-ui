// Recognise the vocabulary of authored expressions. An unknown word declines the
// whole candidate, so prose cannot silently become a product of italic letters.
const names = new Set("GDP INV NX GNP RIN ROUT NNP DEP Et Sn Ncut deflator nomGDP realGDP growth".split(" "));
const commands = new Set("sin cos tan sec csc cot ln log exp arctan arcsin arccos theta rho pi lim max min Delta".split(" "));

function translate(source: string): string | null {
  const tokens = source.match(/[A-Za-z]+\d*|\d+(?:\.\d+)?|\*\*|<=|>=|->|=>|==|\.\.\.|\s+|./g) ?? [];
  let i = 0;
  function group(end = ""): string {
    let result = "";
    while (i < tokens.length && tokens[i] !== end) result += atom();
    if (end && tokens[i++] !== end) throw Error();
    return result;
  }
  function atom(): string {
    const t = tokens[i++];
    if (!t) throw Error();
    if (t === "(") return "(" + group(")") + ")";
    if (t === "{") return "{" + group("}") + "}";
    if (t === "[") {   // a bracket group, or an interval closed by either bracket: [1, infinity)
      let inner = "";
      while (i < tokens.length && tokens[i] !== "]" && tokens[i] !== ")") inner += atom();
      if (i >= tokens.length) throw Error();
      return "[" + inner + tokens[i++];
    }
    if (t === "sqrt" || t === "Rational") {
      if (tokens[i++] !== "(") throw Error();
      if (t === "sqrt") return "\\sqrt{" + group(")") + "}";
      const numerator = group(",");
      return "\\frac{" + numerator + "}{" + group(")") + "}";
    }
    if (["^", "**", "_"].includes(t)) {
      // A signed exponent: x^-2, and x^-1/2 (the whole fraction is the exponent).
      if (tokens[i] === "-" && tokens[i + 1] && /^[\dA-Za-z]/.test(tokens[i + 1])) {
        i++;
        let value = "-" + atom();
        if (/^-\d+$/.test(value) && tokens[i] === "/" && /^\d+$/.test(tokens[i + 1] ?? "")) { value += "/" + tokens[i + 1]; i += 2; }
        return (t === "_" ? "_" : "^") + "{" + value + "}";
      }
      const argument = atom();
      const value = /^[({]/.test(argument) ? argument.slice(1,-1) : argument;
      return (t === "_" ? "_" : "^") + "{" + value + "}";
    }
    if (commands.has(t)) return "\\" + t + " ";
    if (t === "infinity") return "\\infty ";
    if (t === "integral") return "\\int ";
    if (t === "sum") return "\\sum ";
    if (t === "and") return "\\quad\\text{and}\\quad ";
    if (t === "d" && tokens[i] === "/" && /^d[a-z]$/.test(tokens[i + 1] ?? "")) { const v = tokens[i + 1][1]; i += 2; return "\\frac{\\mathrm{d}}{\\mathrm{d}" + v + "}"; }
    if (/^d(?:x|u|v|w|t|theta)$/.test(t)) return "\\,\\mathrm{d}" + (t === "dtheta" ? "\\theta " : t[1]);
    if (t === "uv" || /^[A-D]x$/.test(t)) return t;
    if (t === "->") return "\\to ";
    if (t === "=>") return "\\Rightarrow ";
    if (t === "==") return "=";
    if (t === "...") return "\\dots ";
    if (t === "~") return "\\sim ";
    if (/^([a-zA-Z]|fm)\d+$/.test(t)) return t.replace(/(\d+)$/, "_{$1}");
    if (names.has(t)) return "\\mathrm{" + t + "}";
    if (t === "*") return "\\,";
    if (t === "<=" || t === ">=") return t === "<=" ? "\\le " : "\\ge ";
    if (/^(?:[a-zA-Z]|\d+(?:\.\d+)?|[-+=!/',|<>]|\s+)$/.test(t)) return t;
    throw Error();
  }
  try { return group().trim() || null; } catch { return null; }
}

export function symbolicToTex(source: string): string | null {
  const tex = translate(source);
  if (!tex || source.includes("=")) return tex;
  // Backend SymPy expressions describe residuals equal to zero.
  return tex + " = 0";
}

// ── Prose scanner ──────────────────────────────────────────────────────────
// Backend-authored text (reference statements, topic names) is English prose
// with ASCII math inside it: "let u = x^2 + 1 so that du = 2x dx". The scanner
// finds the maximal runs of mathematical tokens, translates each, and leaves
// every other character alone. A run that does not translate stays as text.
type Kind = "ws" | "prose" | "term" | "open" | "close" | "op" | "cmd" | "head" | "var" | "weak" | "num";
const LEX = /e\.g\.|i\.e\.|[A-Za-z]+(?:-[A-Za-z]+)*-[A-Za-z]{2,}(?:-[A-Za-z]+)*|[A-Za-z]{2,}(?:-[A-Za-z]+)+|[A-Za-z]+(?:['’][A-Za-z]+)+|[A-Za-z]+\d*|\d+(?:\.\d+)?|\s+|->|=>|==|<=|>=|\.\.\.|./g;
const functions = new Set("sin cos tan sec csc cot ln exp arctan arcsin arccos sqrt theta pi rho Delta infinity".split(" "));
// Also ordinary English words: mathematical only with something mathematical after them.
const heads = new Set("sum integral lim max min log".split(" "));
const strongOps = new Set("= < > <= >= -> => == ~ ^ _ + * /".split(" "));
const ops = new Set([...strongOps, "-", "|", "'", "!"]);
const differential = /^d(?:x|u|v|w|t|theta)$/;
// "9.81 m/s", "0.02 m": a unit after a number ends the mathematics before it.
const units = /\s*\b(?:m|kg|g|N|L|J|W)\s*\/\s*(?:s|m|kg|h|min|L)(?![A-Za-z])|(?<=\d)\s+[msgNJWKVL]$/;

function classify(t: string): Kind {
  if (/^\s+$/.test(t)) return "ws";
  if (/^\d/.test(t)) return "num";
  if ("([{".includes(t)) return "open";
  if (")]}".includes(t)) return "close";
  if (",;:.".includes(t) || t === "...") return "term";
  if (ops.has(t)) return "op";
  if (functions.has(t) || differential.test(t)) return "cmd";
  if (heads.has(t)) return "head";
  if (t === "a" || t === "A" || t === "I") return "weak";   // English words too: need an operator beside them
  if (/^[A-Za-z]$/.test(t) || /^(?:[A-Za-z]|fm)\d+$/.test(t) || t === "uv" || /^[A-D]x$/.test(t)) return "var";
  return "prose";
}

function scanProse(source: string): string {
  const tokens = source.match(LEX) ?? [];
  const kinds = tokens.map(classify);
  const mathy = (k: Kind | undefined) => k === "var" || k === "weak" || k === "num" || k === "cmd" || k === "head";
  const skip = (i: number, step: number) => { while (kinds[i] === "ws") i += step; return i; };
  const arrow = (t: string) => t === "->" ? "→" : t === "=>" ? "⇒" : t;
  let out = "";
  let i = 0;
  while (i < tokens.length) {
    const k = kinds[i];
    const next = kinds[skip(i + 1, 1)];
    const attached = kinds[i + 1];
    // A prose word with "(" straight after it ("node(s)") is not a function application: skip the group.
    if (k === "prose" && tokens[i + 1] === "(") {
      let depth = 0, j = i + 1;
      for (; j < tokens.length; j++) { if (tokens[j] === "(") depth++; else if (tokens[j] === ")" && --depth === 0) break; }
      if (j < tokens.length) { out += tokens.slice(i, j + 1).join(""); i = j + 1; continue; }
    }
    // Attached to something that is not mathematics ("kg/m", "m²"): leave it.
    const before = i > 0 ? kinds[i - 1] : "ws";
    const detached = !(before === "prose" || before === "op");
    const starts = detached && (mathy(k) && !(k === "head" && (next === "head" || !(mathy(next) || next === "op" || next === "open")))
      || k === "open" && (mathy(next) || tokens[skip(i + 1, 1)] === "-" || next === "open")
      || (tokens[i] === "-" || tokens[i] === "|") && (mathy(attached) || attached === "open"));
    if (!starts) { out += arrow(tokens[i++]); continue; }
    // Grow the run. `safe` is the last index at bracket depth 0, so a run that
    // walks into a prose parenthesis is cut back to before it.
    let j = i, depth = 0, safe = i - 1;
    const opens: number[] = [];
    for (; j < tokens.length; j++) {
      const kj = kinds[j];
      if (kj === "prose") break;
      if (kj === "term" && !(depth > 0 && tokens[j] === ",")) break;
      // "u (n = 1)": a spaced parenthesis holding a relation is an aside, not a factor.
      if (kj === "open" && depth === 0 && j > i && kinds[j - 1] === "ws" && aside(j)) break;
      if (kj === "open") { opens.push(j); depth++; }
      else if (kj === "close") { if (depth === 0) break; depth--; opens.pop(); }
      if (depth === 0) safe = j;
    }
    let end = depth > 0 ? opens[0] - 1 : safe;
    // "0.02 m²": the last token runs straight into a character that is not mathematics.
    if (kinds[end + 1] === "prose" && end >= i) end--;
    const unit = tokens.slice(i, safe + 1).join("").search(units);
    if (unit >= 0) { let length = 0, n = i; while (n <= end && length + tokens[n].length <= unit) length += tokens[n++].length; end = Math.min(end, n - 1); }
    let start = i;
    // Trim: spaces, dangling operators, and a/A/I standing as English words.
    const binary = (t: string) => strongOps.has(t) || t === "-";
    for (let changed = true; changed && end >= start;) {
      changed = false;
      if (kinds[end] === "ws") { end--; changed = true; continue; }
      if (kinds[start] === "ws") { start++; changed = true; continue; }
      const prev = skip(end - 1, -1);
      if (kinds[end] === "op" && binary(tokens[end]) && !("+-".includes(tokens[end]) && kinds[end - 1] !== "ws" && end > start)) { end--; changed = true; continue; }
      if (kinds[end] === "open") { end--; changed = true; continue; }
      if (kinds[end] === "weak" && !(prev >= start && (kinds[prev] === "op" && binary(tokens[prev]) || prev === end - 1 && kinds[prev] === "num"))) { end--; changed = true; continue; }
      if (kinds[end] === "head") { end--; changed = true; continue; }
      const after = skip(start + 1, 1);
      if (kinds[start] === "op" && !"-|".includes(tokens[start])) { start++; changed = true; continue; }
      if (kinds[start] === "weak" && !(after <= end && (kinds[after] === "op" || after === start + 1 && kinds[after] === "open"))) { start++; changed = true; continue; }
    }
    const run = tokens.slice(start, end + 1);
    const runKinds = kinds.slice(start, end + 1);
    const text = run.join("");
    const symbolic = runKinds.some(kk => kk === "var" || kk === "weak" || kk === "cmd" || kk === "head");
    const strong = symbolic
      ? runKinds.some((kk, n) => kk === "cmd"
        || kk === "op" && (strongOps.has(run[n]) || run[n] === "-" && n > 0)
        || kk === "num" && (runKinds[n + 1] === "var" || runKinds[n + 1] === "open")
        || (kk === "var" || kk === "weak") && runKinds[n + 1] === "open"
        || kk === "head" && ["var", "cmd", "open", "op"].includes(runKinds.slice(n + 1).find(x => x !== "ws") ?? "")
        || n === 0 && run[0] === "[" && run.includes(","))
      // Numbers alone ("2-3", "24/7", "1960") are mathematics only with a relation or a power.
      : run.some(t => /^(?:=|<|>|<=|>=|\^)$/.test(t));
    const operands = symbolic || runKinds.includes("num");
    // A lone letter is a variable when it stands as its own word and is not a unit after a number.
    const lone = run.length === 1 && runKinds[0] === "var"
      && kinds[skip(start - 1, -1)] !== "num" && !["op", "prose", "num", "open"].includes(kinds[end + 1] ?? "ws")
      && !(tokens[end + 1] === "." && kinds[end + 3] === "num");   // "p. 12" is a page
    const ok = end >= start && operands && (strong || lone);
    const tex = ok ? translate(text) : null;
    if (!tex) {
      // Not mathematics after all: emit the first token as text and carry on after it.
      out += arrow(tokens[i++]);
      continue;
    }
    out += tokens.slice(i, start).map(arrow).join("") + "$" + tex.replace(/^\\,/, "") + "$";
    i = end + 1;
  }
  return out;

  // Does the parenthesis opening at `open` hold a relation at its own level?
  function aside(open: number): boolean {
    let depth = 0;
    for (let n = open; n < tokens.length; n++) {
      if (kinds[n] === "open") depth++;
      else if (kinds[n] === "close" && --depth === 0) return false;
      else if (depth === 1 && /^(?:=|<|>|<=|>=|==)$/.test(tokens[n])) return true;
    }
    return false;
  }
}

/** Typesets the ASCII mathematics inside backend-written prose; text that already carries TeX, code or a URL is left alone. */
export function upgradeAuthored(source: string): string {
  if (/\$|\\[([]|`|:\/\//.test(source)) return source;
  // "name — expression": a backend SymPy residual after the last dash.
  const split = source.lastIndexOf(" — ");
  if (split >= 0) {
    const tail = source.slice(split + 3);
    const tex = /[=*+/^]|-/.test(tail) || /^\S+$/.test(tail) ? symbolicToTex(tail) : null;
    if (tex) return scanProse(source.slice(0, split)) + " — $" + tex + "$";
  }
  return scanProse(source);
}
