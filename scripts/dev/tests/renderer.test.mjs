import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, globSync, existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import katex from "katex";
import { upgradeAuthored, symbolicToTex } from "../../../lib/text/asciiMath.ts";
import { tokenize } from "../../../lib/text/preprocess.ts";

// Load the actual TSX entry points. Node strips types but does not compile JSX.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".")) {
      const url = new URL(specifier, context.parentURL);
      for (const ext of [".ts", ".tsx"]) if (existsSync(fileURLToPath(url) + ext)) return {url:url.href+ext,shortCircuit:true};
    }
    return next(specifier,context);
  },
  load(url, context, next) {
    if (!url.endsWith(".tsx")) return next(url,context);
    const source = ts.transpileModule(readFileSync(new URL(url),"utf8"), {compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
    return {source,format:"module",shortCircuit:true};
  }
});
const {default: Markdown} = await import("../../../components/MathMarkdown.tsx");
const html = (text,kind="model",streaming=false) => renderToStaticMarkup(React.createElement(Markdown,{kind,streaming},text));
const fixtures = JSON.parse(readFileSync(new URL("./fixtures.json",import.meta.url)));
const equations = s => (s.match(/class="katex"/g) ?? []).length;
const displays = s => (s.match(/class="katex-display"/g) ?? []).length;
for (const [id,source] of Object.entries(fixtures)) test(id, () => {
  const n = Number(id.slice(1));
  const kind = n >= 11 && n <= 18 || n===20 || n===21 ? "authored" : n===19 ? "plain" : n===22 ? "inline" : "model";
  if (n===10) {
    for (const line of source.split("\n")) assert.doesNotMatch(html(JSON.parse(line),"model",true),/katex-error|katex-display/);
    return;
  }
  const result = html(source,kind);
  assert.doesNotMatch(result,/class="katex-error"/);
  if ([1,2,3,4,5,8].includes(n)) assert.equal(displays(result),n===8 ? 2 : 1);
  if (n===1) {assert.equal(equations(result),3); assert.match(result,/Source 1: Textbook/); assert.doesNotMatch(result,/Citations:/);}
  if (n===2) assert.match(result,/<ol>[\s\S]*<li>/);
  if (n===4) assert.equal(equations(result),3);
  if (n===6) {assert.equal(equations(result),1); for(const cost of ["$560","$600","$40"]) assert.ok(result.includes(cost));}
  if (n===7) {assert.equal(equations(result),0); assert.match(result,/Source 2: CH\^2 notes/); assert.match(result,/href="https:\/\/example.com\/a_b"/); assert.match(result,/\[x_0, x_n\]/);}
  if (n===9) for (const markup of ["<table>","<del>","<code>","<ul>"]) assert.ok(result.includes(markup));
  if ([11,12,13,14,17,18,20,21,22].includes(n)) assert.ok(equations(result)>0);
  if ([15,16,19].includes(n)) assert.equal(equations(result),0);
  if (n===19) {assert.match(result,/2\*x\*y/);assert.doesNotMatch(result,/<(?:ol|ul|h1|em)>/);}
  if (n===23) assert.equal((result.match(/<p>/g)??[]).length,4);
  if (n===26) {assert.equal(equations(result),2); assert.equal((result.match(/class="math-literal"/g)??[]).length,2);}
  if (n===27) assert.doesNotMatch(result,/&lt;|<sup>|<sub>/);
});

test("inline nesting, safe URLs and literal student text",()=>{
  const result = html("## Title\n\n[bad](javascript:alert) **yes** $$x$$","inline");
  assert.doesNotMatch(result,/<p>|<h2|javascript:|katex-display/);
  assert.match(result,/<strong>yes/);
  assert.equal(html("# <img>\n*x* & bye","plain"),'<span class="plain"># &lt;img&gt;\n*x* &amp; bye</span>');
  assert.match(html("from $5 to $10 then $x$"),/from \$5 to \$10 then/);
  assert.match(html("1. $$x=2$$"),/<li>[\s\S]*katex-display/);
});

test("streaming withholds an unterminated math tail and never loses text",()=>{
  const intro = fixtures.F02 + "\n\n";
  const visible = r => r.replace(/<[^>]*>/g,"").replaceAll("&#x27;","'").trimEnd();
  const before = visible(html(intro,"model",true));
  for (const tail of ["$$\\frac{d}{dx}\\Bigl","$$f(x) = \\frac{1}{2}","$x_y + z","\\[a*b + c","\\(q","\\begin{aligned} a &= b"]) {
    for (let i=1;i<=tail.length;i++) {
      const result=html(intro+"Lead text "+tail.slice(0,i),"model",true);
      assert.doesNotMatch(result,/katex-error|math-literal/);
      const shown=visible(result);
      assert.ok(shown.startsWith(before),"text before the span still shows");
      assert.ok(shown.endsWith("Lead text"),`math source withheld: ${tail.slice(0,i)} -> ${shown.slice(-40)}`);
    }
    // Stream ends: the same text renders in full (unclosed source falls back to visible text).
    const done=visible(html(intro+"Lead text "+tail,"model",false));
    assert.ok(done.includes("Lead text "+tail.slice(0,2)),`${tail} -> ${done.slice(-40)}`);
  }
  // A closed span renders as math while still streaming; plain text and currency are untouched.
  assert.match(html("so $x^2$ and","model",true),/katex/);
  assert.match(visible(html("from $5 to $10","model",true)),/from \$5 to \$10$/);
  assert.equal(visible(html("half $x_","plain",true)),"half");
});

test("an unterminated code fence still streams as plain text",()=>{
  const tail="```js\nconst x = '$3';";
  for (let i=1;i<=tail.length;i++) {
    const visible=html("Intro\n\n"+tail.slice(0,i),"model",true).replace(/<[^>]*>/g,"").replaceAll("&#x27;","'").trimEnd();
    assert.ok(visible.endsWith(tail.slice(0,i).trimEnd()),tail.slice(0,i));
  }
});

test("ASCII mathematics inside authored prose",()=>{
  const cases = {
    "the terms alternate in sign: a_n = (-1)^(n+1) b_n with b_n = 1/n > 0.": "the terms alternate in sign: $a_{n} = (-1)^{n+1} b_{n}$ with $b_{n} = 1/n > 0$.",
    "if b_n > 0, b_n is decreasing, and lim b_n = 0, then the alternating series sum (-1)^n b_n converges.": "if $b_{n} > 0$, $b_{n}$ is decreasing, and $\\lim  b_{n} = 0$, then the alternating series $\\sum  (-1)^{n} b_{n}$ converges.",
    "sum 1/n is the harmonic series (p = 1) and diverges.": "$\\sum  1/n$ is the harmonic series $(p = 1)$ and diverges.",
    "let u = x^2 + 1 so that du = 2x dx": "let $u = x^{2} + 1$ so that $\\mathrm{d}u = 2x \\,\\mathrm{d}x$",
    "Power rule in u (n = -1/2)": "Power rule in $u$ $(n = -1/2)$",
    "Antiderivative of x^-1/2 is 2 sqrt(x)": "Antiderivative of $x^{-1/2}$ is $2 \\sqrt{x}$",
    "the tail integral of x^-p on [1,infinity) has p=2 > 1": "the tail integral of $x^{-p}$ on $[1,\\infty )$ has $p=2 > 1$",
    "Ratio Test — r - 1/(1 + 1/n)**n": "Ratio Test — $r - 1/(1 + 1/n)^{n} = 0$",
  };
  for (const [source,expected] of Object.entries(cases)) {
    assert.equal(upgradeAuthored(source),expected);
    assert.doesNotMatch(html(source,"authored"),/katex-error/);
  }
  // English that must stay English: a/A/I as words, hyphenated terms, units, pages, plain numbers, existing TeX.
  for (const source of [
    "A clean substitution, not a trig reduction", "after applying parts twice the original integral I reappears",
    "the p-series test and the n-th root", "At section 1 the area is 0.02 m² and the velocity is 3.0 m/s.",
    "GDP = 560 billion dollars in 1960", "see pages 2-3, open 24/7", "the sum of the first max 3 attempts",
    "You already wrote $u = x$ here, so x stays", "Real GDP is inflation-adjusted (valued in constant base-year prices)",
  ]) assert.equal(upgradeAuthored(source),source);
  assert.equal(upgradeAuthored("Use g = 9.81 m/s² [Calculus Volume 2, p. 261]"),"Use $g = 9.81$ m/s² [Calculus Volume 2, p. 261]");
  assert.equal(equations(html("You never said why b_n = 1/n decreases.","inline")),1);
  assert.equal(equations(html("i think u = x^2 and b_n -> 0","plain")),0);
});

test("entire authored problem corpus and distinct symbolic equations",t=>{
  const dir = process.env.HOOT_BACKEND_ROOT ?? fileURLToPath(new URL("../../../../ai-ta-backend/",import.meta.url));
  const files=globSync("apollo/subjects/**/problems/*.json",{cwd:dir});
  assert.ok(files.length>=70,"set HOOT_BACKEND_ROOT to the backend checkout");
  const symbols=new Set();
  for(const path of files) {
    const data=JSON.parse(readFileSync(dir+"/"+path,"utf8"));
    const source=data.problem_text;
    const result=html(source,"authored");
    const calculus=/\bintegral\b|integral_|sum_/.test(source);
    if (calculus) {
      assert.ok(equations(result)>0,path);
      const pieces=tokenize(upgradeAuthored(source),false);
      const prose=pieces.filter(p=>p.type==="text").map(p=>p.value).join("");
      assert.doesNotMatch(prose,/sum_|integral_|\bintegral [a-z(0-9]|\^|<=|[TS]_4/,path);
      for(const p of pieces.filter(p=>p.type==="inline")) {
        assert.doesNotMatch(p.value,/Evaluate|whether|Use |Report|converges|approximately|smallest|Rule/,path);
      }
    } else assert.doesNotMatch(upgradeAuthored(source),/\$[^$]*(?:mathrm|kg|\bm\b|\bs\b)[^$]*\$/,path);
    // Prose is never rewritten: outside the $…$ spans the text is the source's own, in order.
    let at=0;
    for(const piece of upgradeAuthored(source).split(/\$[^$]*\$/)) {const found=source.indexOf(piece,at); assert.ok(found>=0,path+": "+piece); at=found+piece.length;}
    assert.doesNotMatch(result,/math-literal|katex-error/,path);
    for(const node of data.reference_solution) if(node.content.symbolic) symbols.add(node.content.symbolic);
  }
  for(const s of symbols) {
    const tex=symbolicToTex(s);
    assert.ok(tex,s);
    assert.doesNotThrow(()=>katex.renderToString(tex,{throwOnError:true}),s);
  }
  t.diagnostic(files.length+" problems, "+symbols.size+" distinct symbolic expressions");
});
