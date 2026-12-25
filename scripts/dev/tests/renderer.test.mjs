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
import { citationLabel, externalSourceUrl, placeNote, shiftIntoWindow } from "../../../lib/text/citations.ts";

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
const {default: Markdown, citationLabels} = await import("../../../components/MathMarkdown.tsx");
const {tokenize} = await import("../../../lib/text/preprocess.ts");   // its imports need the resolve hook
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

test("citation markers: page and section locators",()=>{
  assert.equal(citationLabel("[Textbook, p. 12]"),"Textbook, p. 12");
  assert.equal(citationLabel("[Week 3 Slides, Week 3, p. 8-9]"),"Week 3 Slides, Week 3, p. 8-9");
  assert.equal(citationLabel("[Demand Functions for Cobb-Doug, §8.2]"),"Demand Functions for Cobb-Doug, §8.2");
  assert.equal(citationLabel("[Partial Derivatives, §A.3]"),"Partial Derivatives, §A.3");
  assert.equal(citationLabel("[Title, § 4.13]"),"Title, § 4.13");
  // Brackets that are mathematics or prose are never citations.
  for (const marker of ["[0, 1]","[a, b]","[x_0, x_n]","[Title, §]","[Title, §8.2, more]","[Intermediate Micro]","[Title, §8.2"]) assert.equal(citationLabel(marker),null,marker);
});
test("a section-anchored citation becomes a numbered note and its trailer is stripped",()=>{
  const marker="[Demand Functions for Cobb-Doug, §8.2]";
  const result=html("You spend a fixed share of income on each good. "+marker+"\n\nThe interval [0, 1] stays text. [Budget Sets, p. 4]\n\nCitations: "+marker+", [Budget Sets, p. 4]");
  assert.match(result,/Source 1: Demand Functions for Cobb-Doug, §8\.2/);
  assert.match(result,/Source 2: Budget Sets, p\. 4/);
  assert.doesNotMatch(result,/Citations:/);
  assert.ok(result.includes("[0, 1]"));
  assert.equal((result.match(/class="citation-chip"/g) ?? []).length,2);
});
test("Apollo review pointers: a web section opens the section view, a PDF pointer renders as before",async()=>{
  const {CitationChip}=await import("../../../components/CitationChip.tsx");
  const {reviewChipMeta}=await import("../../../lib/apollo/reviewPointer.ts");
  const chip=meta=>renderToStaticMarkup(React.createElement(CitationChip,{meta}));
  // The mapping the report panel used before web sources existed.
  const before=r=>{
    const bare=r.label.replace(/^\[/,"").replace(/\]$/,"");
    const label=typeof r.page==="number"&&!bare.includes(`p. ${r.page}`)?`[${bare}, p. ${r.page}]`:`[${bare}]`;
    return {label,doc_type:"Course material",file:bare,page:r.page,upload_id:r.upload_id??null,doc_id:r.doc_id};
  };
  const web={doc_id:31,label:"[Demand Functions for Cobb-Doug, §8.2]",page:null,upload_id:null,source_url:"https://book.example/micro/demand/cobb_douglas",section:"8.2",chunk_ids:[7,8]};
  assert.match(chip(reviewChipMeta(web)),/href="\/source\/section\?doc_id=31#c=7%2C8&amp;t=/);
  // The document id may arrive as a string.
  assert.match(chip(reviewChipMeta({...web,doc_id:"31"})),/href="\/source\/section\?doc_id=31#c=7%2C8/);
  // A web document with no section number, whose URL the chip would not link, is still "web": the URL alone decides.
  assert.match(chip(reviewChipMeta({...web,section:null,source_url:"https://x.example/a b"})),/href="\/source\/section\?doc_id=31#/);
  const unchanged=[
    {doc_id:91,label:"[Notes, p. 4]",page:4,upload_id:17,source_url:null,section:null,chunk_ids:[]},   // new backend, stored PDF
    {doc_id:91,label:"[Notes]",page:4,upload_id:null,source_url:null,section:null,chunk_ids:[]},       // new backend, no upload
    {doc_id:91,label:"[Notes, p. 4]",page:4},                                                          // older backend
    {doc_id:"chunk-1",label:"[Textbook, p. 18]",page:18},                                              // chunk-id fallback
    {doc_id:31,label:"[Demand, §8.2]",page:null,upload_id:null},                                       // web pointer, older backend
  ];
  for (const r of unchanged) assert.equal(chip(reviewChipMeta(r)),chip(before(r)),JSON.stringify(r));
  assert.match(chip(reviewChipMeta(unchanged[0])),/href="\/source\?upload_id=17&amp;page=4#/);
});
test("source chip links: PDF viewer, web section page, or plain label",async()=>{
  const {CitationChip}=await import("../../../components/CitationChip.tsx");
  const chip=meta=>renderToStaticMarkup(React.createElement(CitationChip,{meta,index:1}));
  const url="https://book.example/textbooks/micro/consumer/demand/cobb_douglas";
  // A web section whose document is known opens Hoot's section view, with the cited chunks in the hash.
  const section=chip({label:"[Demand Functions for Cobb-Doug, §8.2]",source_url:url,section:"8.2",page:null,teacher_upload_id:null,doc_id:31,chunk_ids:[101,102]});
  assert.match(section,/href="\/source\/section\?doc_id=31#c=101%2C102&amp;t=Demand\+Functions\+for\+Cobb-Doug%2C\+%C2%A78\.2"/);
  assert.match(section,/rel="noopener"/);
  assert.doesNotMatch(section,/noreferrer|book\.example/);
  assert.match(chip({label:"[T, §1.1]",source_url:url,doc_id:"31",chunk_ids:null}),/href="\/source\/section\?doc_id=31#t=/);
  // Without a document id (older payloads) the chip links straight to the original page.
  const web=chip({label:"[Demand Functions for Cobb-Doug, §8.2]",source_url:url,section:"8.2",page:null,teacher_upload_id:null});
  assert.ok(web.includes('href="'+url+'"'));
  assert.match(web,/target="_blank"/);
  assert.match(web,/rel="noopener noreferrer"/);
  assert.match(web,/Demand Functions for Cobb-Doug, §8\.2/);
  assert.doesNotMatch(web,/\[Demand/);
  // A web section whose URL the chip would not link still opens the section view (the PDF viewer has no file for it).
  assert.match(chip({label:"[T, §1.1]",source_url:"https://x.example/a b",section:"1.1",doc_id:31}),/href="\/source\/section\?doc_id=31#/);
  assert.match(chip({label:"[T, §1.1]",section:"1.1",doc_id:31}),/href="\/source\/section\?doc_id=31#/);
  // A document id without a web URL is a PDF review pointer: the PDF viewer, as before.
  assert.match(chip({label:"[Notes, p. 2]",page:2,doc_id:91}),/href="\/source\?doc_id=91&amp;page=2#/);
  // An uploaded PDF still opens in the /source viewer, even when a URL is also present.
  const pdf=chip({label:"[Budget Sets, p. 4]",page:4,teacher_upload_id:"17",source_url:url,doc_id:31});
  assert.match(pdf,/href="\/source\?upload_id=17&amp;page=4#/);
  // Anything that is not an absolute http(s) URL never becomes a link.
  for (const bad of ["javascript:alert(1)","/relative","data:text/html,x","ftp://x.example/a","https://x.example/a b","",null,undefined,5]) {
    assert.equal(externalSourceUrl(bad),null,String(bad));
    assert.doesNotMatch(chip({label:"[T, §1.1]",source_url:bad}),/<a /,String(bad));
  }
  assert.equal(externalSourceUrl(" "+url+" "),url);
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

// The rendered page split into the TeX each equation was given and the text a reader sees outside the equations.
function typeset(rendered) {
  const tex = [...rendered.matchAll(/<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/g)].map(m => m[1].trim());
  let text = "", depth = 0;
  for (const part of rendered.split(/(<[^>]*>)/)) {
    if (depth) depth += part.startsWith("<span") ? 1 : part === "</span>" ? -1 : 0;
    else if (part === '<span class="katex">') depth = 1;
    else if (!part.startsWith("<")) text += part;
  }
  return {tex, text:text.replaceAll("&#x27;","'")};
}

test("a dollar sign escaped inside inline maths stays part of that equation",()=>{
  const reply = "Divide the fee for a ticket ($t_1=\\$7$) by the fee for a pass ($t_2=\\$4$). What is the ratio?";
  const cases = [
    [reply, ["t_1=\\$7","t_2=\\$4"], "Divide the fee for a ticket () by the fee for a pass (). What is the ratio?"],
    ["The sheet gives $t_1=\\$7$ per ride and $t_2=\\$4$ per day.", ["t_1=\\$7","t_2=\\$4"], "The sheet gives  per ride and  per day."],
    ["A fee of \\(t=\\$7\\) applies.", ["t=\\$7"], "A fee of  applies."],
    ["A sign $\\$$ alone, $\\$7$ first, $c=7\\$$ last.", ["\\$","\\$7","c=7\\$"], "A sign  alone,  first,  last."],
    ["$$t=\\$7$$", ["t=\\$7"], ""],
    ["\\[t=\\$7\\]", ["t=\\$7"], ""],
    ["$t=\\$7$", ["t=\\$7"], ""],
    ["- $t=\\$7$\n- next", ["t=\\$7"], "next"],
    ["| fee |\n|---|\n| $t=\\$7$ |", ["t=\\$7"], "fee"],
    ["- or [the fee $t=\\$7$ applies] here", ["t=\\$7"], "or [the fee  applies] here"],
    ["- see [the fee $t=\\$7$](https://e.example) too", ["t=\\$7"], "see the fee  too"],
  ];
  for (const kind of ["model","inline","plain","authored"]) for (const [source,tex,text] of cases) {
    if ((kind==="plain" || kind==="authored") && /^[-|]/.test(source)) continue;   // no markdown in these kinds
    const result = html(source,kind);
    assert.doesNotMatch(result,/katex-error|math-literal/,kind+": "+source);
    assert.deepEqual(typeset(result).tex,tex,kind+": "+source);
    assert.equal(typeset(result).text.trim(),text,kind+": "+source);
  }
  // Every prefix of a streaming reply is withheld or typeset, never shown as broken source.
  for (let i=1;i<=reply.length;i++) {
    const {text} = typeset(html(reply.slice(0,i),"model",true));
    assert.doesNotMatch(text,/[\\_]|t=|\$\$/,reply.slice(0,i));
  }
});

test("currency in prose is never read as maths",()=>{
  const cases = [
    ["Lunch costs $3 and $p_2=2$ here.", ["p_2=2"], "Lunch costs $3 and  here."],
    ["It is $3 per unit and $2 per unit.", [], "It is $3 per unit and $2 per unit."],
    ["Divide the first price ($3) by the second ($2).", [], "Divide the first price ($3) by the second ($2)."],
    ["The fee is $3, so $r=\\frac{3}{2}$ holds.", ["r=\\frac{3}{2}"], "The fee is $3, so  holds."],
    ["Either $3 or \\$2 works.", [], "Either $3 or $2 works."],
    ["It costs \\$5 in total.", [], "It costs $5 in total."],
    ["Between \\$5 and \\$9, so $x=2$.", ["x=2"], "Between $5 and $9, so ."],
  ];
  for (const kind of ["model","inline"]) for (const [source,tex,text] of cases) {
    const result = typeset(html(source,kind));
    assert.deepEqual(result.tex,tex,kind+": "+source);
    assert.equal(result.text.trim(),text,kind+": "+source);
  }
  // Backend-written prose shows an escaped dollar as a dollar; what a student typed stays as typed.
  assert.equal(typeset(html("It costs \\$5 in total.","authored")).text,"It costs $5 in total.");
  assert.equal(typeset(html("It costs \\$5 in total.","plain")).text,"It costs \\$5 in total.");
  assert.equal(typeset(html("It is $3 per unit and $2 per unit.","plain")).text,"It is $3 per unit and $2 per unit.");
});

test("ordinary maths, delimiter forms and code are passed through as written",()=>{
  const source = "Let $x_1$ and $u(x_1,x_2)=ax_1+bx_2$.\n\n$$a+b$$\n\nNote \\(c_1\\) and:\n\n\\[d^2\\]\n\nRun `$y=\\$7$` or:\n\n```\n$z=\\$4$\n```";
  const result = html(source);
  assert.deepEqual(typeset(result).tex,["x_1","u(x_1,x_2)=ax_1+bx_2","a+b","c_1","d^2"]);
  assert.equal(displays(result),2);
  assert.ok(result.includes("<code>$y=\\$7$</code>"));
  assert.ok(result.includes("<code>$z=\\$4$\n</code>"));
});

test("a citation marker is kept whole whatever dollars its title holds",()=>{
  for (const label of ["From $5 to \\$9, p. 12","Budget $p=\\$3$, p. 12","Earning $5 a day, p. 12","Fees $p=\\$3$, §8.2"]) {
    const source = "See ["+label+"] ok";
    assert.deepEqual(citationLabels(source),[label]);
    for (const kind of ["model","inline"]) assert.ok(html(source,kind).includes('aria-label="Source 1: '+label+'"'),kind+": "+source);
    assert.match(html(source),/<section class="sources">/);
  }
});

test("two dollar equations written with no space between them are both typeset",()=>{
  for (const kind of ["model","inline","plain","authored"]) {
    const result = html("So $p=\\$3$$q=\\$2$ here.",kind);
    assert.doesNotMatch(result,/katex-error|math-literal/,kind);
    assert.deepEqual(typeset(result).tex,["p=\\$3","q=\\$2"],kind);
  }
});

// Each: source, the TeX typeset, and what a reader must still get from the markdown around it.
const LABELLED_MATHS = [
  ["a link whose label holds display maths stays a link", String.raw`See [the fee $$p=\$3$$](https://e.example/a) and [Text, p. 2].`,
    [String.raw`p=\$3`], [/<a href="https:\/\/e\.example\/a"[^>]*>the fee <span class="katex">/, /aria-label="Source 1: Text, p\. 2"/]],
  ["a citation written straight after such a link keeps its button", String.raw`- See [the fee $$p=\$3$$](https://e.example/a)[Text, p. 2]`,
    [String.raw`p=\$3`], [/<a href="https:\/\/e\.example\/a"[^>]*>the fee <span class="katex">/, /aria-label="Source 1: Text, p\. 2"/]],
  ["a link label that opens with display maths stays a link", String.raw`[$$a$$ costs \$5](https://e.example) v`,
    ["a"], [/<a href="https:\/\/e\.example"[^>]*><span class="katex">/, /costs \$5<\/a> v/]],
  ["display maths inside brackets stays in its sentence", String.raw`See [the fee $$p=\$3$$ applies] here.`,
    [String.raw`p=\$3`], [/See \[the fee <span class="katex">/, /applies\] here\./]],
  ["a label after '!' with a citation locator is not turned into an image", String.raw`Great![Budget $x$ costs \$5, p. 12] ok`,
    ["x"], [/Great!\[Budget <span class="katex">/, /costs \$5, p\. 12\] ok/]],
  ["the address of a link with maths in its label is left as written", String.raw`[$x$ is \$5](https://e.example/Price_\(econ\)) z`,
    ["x"], [/<a href="https:\/\/e\.example\/Price_\(econ\)"/]],
  ["two equations back to back inside a link label are both typeset", String.raw`[$p=\$3$$q=\$2$ and $$d=\$4$$$r=\$1$](https://e.example) z`,
    [String.raw`p=\$3`, String.raw`q=\$2`, String.raw`d=\$4`, String.raw`r=\$1`], [/<a href="https:\/\/e\.example"[^>]*><span class="katex">/]],
];
for (const [name,source,tex,expected] of LABELLED_MATHS) test(name,()=>{
  for (const kind of ["model","inline"]) {
    const result = html(source,kind);
    assert.doesNotMatch(result,/katex-error|katex-display|math-literal|<img/,kind);
    assert.deepEqual(typeset(result).tex,tex,kind);
    for (const pattern of expected) assert.match(result,pattern,kind);
  }
});

test("a citation's label moves only when it would leave the window, and then just far enough", () => {
  const width = 1280;
  for (const [left, right] of [[0, 320], [600, 920], [960, 1280]]) assert.equal(shiftIntoWindow(left, right, width), 0);
  assert.equal(shiftIntoWindow(1000, 1320, width), -48);   // ends 8px inside the right edge
  assert.equal(shiftIntoWindow(1279, 1599, width), -327);
  assert.equal(shiftIntoWindow(-20, 300, width), 28);
  assert.equal(shiftIntoWindow(30, 350, 340), -18);
  assert.equal(shiftIntoWindow(30, 370, 340), -22);        // wider than the room: the start stays readable
});

const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });

test("a citation's label that opens beside its number and inside the window is left where it is", () => {
  const number = box(600, 300, 7, 12);
  for (const note of [box(607, 298, 200, 50), box(614, 318, 200, 50)]) assert.equal(placeNote(note, number, 1280, 720), null);
});

test("a citation's label that opens away from its number goes just below it, or above when below is cut", () => {
  const far = (top) => box(100, top, 200, 50);
  assert.deepEqual(placeNote(far(450), box(600, 300, 7, 12), 1280, 720), { left: 600, top: 316 });
  assert.deepEqual(placeNote(far(100), box(600, 690, 7, 12), 1280, 720), { left: 600, top: 636 });
});

test("a moved citation label stays wholly inside the window on both axes", () => {
  // Past the right edge, so it ends 8px inside it.
  assert.deepEqual(placeNote(box(380, 300, 200, 50), box(373, 300, 7, 12), 390, 844), { left: 182, top: 316 });
  // Cut at the bottom, though beside its number.
  assert.deepEqual(placeNote(box(107, 800, 200, 80), box(100, 802, 7, 12), 390, 844), { left: 100, top: 718 });
  // Taller than either side of the number: it keeps to the top edge.
  assert.deepEqual(placeNote(box(107, 90, 200, 180), box(100, 100, 7, 12), 390, 200), { left: 100, top: 8 });
});

test("a citation's label that covers its number, or is squeezed against the window's edge, is moved", () => {
  const number = box(300, 300, 7, 12);
  assert.deepEqual(placeNote(box(150, 298, 200, 50), number, 390, 844), { left: 182, top: 316 });
  assert.deepEqual(placeNote(box(307, 298, 83, 120), number, 390, 844), { left: 300, top: 316 });
});

test("Jump to latest stays on top of the tap area of a citation number scrolled under it", () => {
  const layer = (file, selector) => {
    const css = readFileSync(new URL(`../../../app/styles/${file}.css`, import.meta.url), "utf8");
    const rule = css.split("\n").find((line) => line.startsWith(`${selector} {`));
    return Number(rule.match(/z-index: (\d+)/)?.[1] ?? 0);
  };
  assert.ok(layer("hoot", ".jump-latest") > layer("shell", ".cite > button::before"));
});
