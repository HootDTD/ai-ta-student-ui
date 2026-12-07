// Hoot answer fixtures for POST /ask/stream.
//
// The text follows the real tutor prompt (ai-ta-backend/ai/prompts/tutor.py):
// the exact headings "## Answer", "## Key Takeaway" and
// "## Check Your Understanding" (the last two only on complex questions),
// numbered lists rather than bullets, inline math as $...$, display math as
// $$...$$ on its own line, and inline citation markers such as
// [Calculus Volume 2, p. 261]. `format_answer` (ai/main_ai.py) then appends an
// optional "Results:" block and a trailing "Citations: [..], [..]" line, which
// is what `tail` reproduces. The UI strips both before rendering.
//
// Each fixture: { key, keywords, body, citations, results? }.
//   body       what is streamed as `token` deltas
//   citations  structured CitationMeta list sent on the final `answer` event

import { CIT } from "./citations.mjs";

const L = (c) => c.label;
const FENCE = "```";

// ---------------------------------------------------------------------------
// long: derivation, 10 display equations, an aligned block, one very wide line
// ---------------------------------------------------------------------------

const LONG_BODY = String.raw`## Answer

Integration by parts reverses the product rule, and applying it twice gives $\int x^2 e^x\,dx = e^x\,(x^2 - 2x + 2) + C$ ${L(CIT.calcText261)}.

1. Start from the product rule for two differentiable functions $u(x)$ and $v(x)$ ${L(CIT.calcText261)}.

$$\frac{d}{dx}\bigl[u(x)\,v(x)\bigr] = u'(x)\,v(x) + u(x)\,v'(x)$$

2. Integrate both sides and rearrange. This is the formula used at every step ${L(CIT.week3Slides)}.

$$\int u\,dv = uv - \int v\,du$$

3. Choose $u = x^2$ and $dv = e^x\,dx$. Differentiating $x^2$ lowers its degree, while integrating $e^x$ leaves it unchanged ${L(CIT.lecture7Notes)}.

$$du = 2x\,dx, \qquad v = e^x$$

4. Apply the formula once. The new integral has a lower power of $x$.

$$\int x^2 e^x\,dx = x^2 e^x - \int 2x\,e^x\,dx$$

5. The remaining integral is still a product, so apply the formula again with $u = 2x$ and $dv = e^x\,dx$.

$$\int 2x\,e^x\,dx = 2x\,e^x - \int 2\,e^x\,dx = 2x\,e^x - 2e^x$$

6. Substitute back and collect the terms.

$$
\begin{aligned}
\int x^2 e^x\,dx &= x^2 e^x - \bigl(2x\,e^x - 2e^x\bigr) + C \\
                 &= x^2 e^x - 2x\,e^x + 2e^x + C \\
                 &= e^x\,(x^2 - 2x + 2) + C
\end{aligned}
$$

7. Check the result by differentiating it. The extra terms cancel and the integrand comes back.

$$\frac{d}{dx}\Bigl[e^x\,(x^2 - 2x + 2)\Bigr] = e^x\,(x^2 - 2x + 2) + e^x\,(2x - 2) = x^2 e^x$$

The same two-pass pattern is a special case of the reduction formula for any positive integer $n$ ${L(CIT.calcText263)}.

$$\int x^n e^x\,dx = x^n e^x - n\int x^{n-1} e^x\,dx$$

Repeating it $n$ times gives the closed form, where the signs alternate and the coefficients are falling factorials.

$$\int x^n e^{x}\,dx = e^{x}\left(x^{n} - n\,x^{n-1} + n(n-1)\,x^{n-2} - n(n-1)(n-2)\,x^{n-3} + \cdots + (-1)^{n}\,n!\right) + C = e^{x}\sum_{k=0}^{n} (-1)^{k}\,\frac{n!}{(n-k)!}\,x^{n-k} + C$$

For a definite integral the boundary term is evaluated at the limits $a$ and $b$ ${L(CIT.calcText263)}.

$$\int_a^b u\,dv = \Bigl[\,uv\,\Bigr]_a^b - \int_a^b v\,du$$

## Key Takeaway

Pick $u$ as the factor that gets simpler when differentiated, so each pass of $\int u\,dv = uv - \int v\,du$ leaves an easier integral than the one before ${L(CIT.week3Slides)}.

## Check Your Understanding

For $\int x \cos x\,dx$, which factor would you choose as $u$ and which as $dv$, and why does that choice make the leftover integral easier?`;

// ---------------------------------------------------------------------------
// steps: procedural answer, numbered list with a nested list
// ---------------------------------------------------------------------------

const STEPS_BODY = String.raw`## Answer

To test an alternating series $\sum (-1)^{n+1} b_n$ for convergence, check two conditions on the positive terms $b_n$, then decide whether the convergence is absolute or conditional ${L(CIT.seriesSlides)}.

Needed: a formula for $b_n$ with $b_n > 0$.

1. Confirm the terms alternate in sign, so the series has the form $\sum (-1)^{n+1} b_n$ or $\sum (-1)^{n} b_n$.
2. Check that the terms shrink: $b_{n+1} \le b_n$ for all $n$ past some index ${L(CIT.calcText512)}.
3. Check that the terms vanish.

$$\lim_{n \to \infty} b_n = 0$$

4. If steps 2 and 3 both hold, the series converges by the Alternating Series Test ${L(CIT.calcText512)}.
5. Classify the convergence by testing $\sum b_n$, the series of absolute values.
   1. If $\sum b_n$ converges, the original series is **absolutely convergent**.
   2. If $\sum b_n$ diverges, the original series is **conditionally convergent**.
6. If step 3 fails, stop: the series diverges by the $n$th-term test, and the Alternating Series Test does not apply.

## Key Takeaway

An alternating series converges when its terms decrease to $0$, and it is only *conditionally* convergent when the series of absolute values diverges ${L(CIT.seriesSlides)}.

## Check Your Understanding

Does $\sum_{n=1}^{\infty} \frac{(-1)^{n+1}}{\sqrt{n}}$ converge absolutely, converge conditionally, or diverge?`;

// ---------------------------------------------------------------------------
// table: comparative answer with a GFM table (math inside cells)
// ---------------------------------------------------------------------------

const TABLE_BODY = String.raw`## Answer

The Ratio Test and the Root Test both compare a series to a geometric series, but they inspect different expressions, so each suits a different kind of term ${L(CIT.seriesSlides)}.

| Test | Compute | Converges when | Diverges when | Best suited to |
| :--- | :--- | :---: | :---: | :--- |
| Ratio | $L = \lim\limits_{n\to\infty} \left\lvert \dfrac{a_{n+1}}{a_n} \right\rvert$ | $L < 1$ | $L > 1$ | factorials such as $n!$ |
| Root | $L = \lim\limits_{n\to\infty} \sqrt[n]{\lvert a_n \rvert}$ | $L < 1$ | $L > 1$ | whole terms raised to $n$ |
| Limit comparison | $c = \lim\limits_{n\to\infty} \dfrac{a_n}{b_n}$ | $\sum b_n$ converges and $0 < c < \infty$ | $\sum b_n$ diverges and $0 < c < \infty$ | rational functions of $n$ |
| Alternating series | $\lim\limits_{n\to\infty} b_n$ | $b_n$ decreases to $0$ | $b_n \not\to 0$ | terms with $(-1)^n$ |

Both the Ratio and the Root Test are inconclusive when $L = 1$, so a different test is needed in that case ${L(CIT.calcText512)}.

## Key Takeaway

Reach for the Ratio Test when you see factorials and for the Root Test when the whole term is an $n$th power, and switch tests whenever the limit equals $1$ ${L(CIT.seriesSlides)}.`;

const TABLE_RESULTS = ["Ratio and Root: inconclusive at L = 1"];

// ---------------------------------------------------------------------------
// code: fenced code block, inline code, and a Results block
// ---------------------------------------------------------------------------

const CODE_BODY = [
  "## Answer",
  "",
  String.raw`The Trapezoidal Rule approximates $\int_a^b f(x)\,dx$ by averaging the left and right endpoint values on each of $n$ equal subintervals of width $h = \frac{b-a}{n}$ ${L(CIT.numericalNotes)}.`,
  "",
  String.raw`$$T_n = \frac{h}{2}\Bigl[f(x_0) + 2f(x_1) + 2f(x_2) + \cdots + 2f(x_{n-1}) + f(x_n)\Bigr]$$`,
  "",
  "1. Compute the step size `h = (b - a) / n`.",
  "2. Evaluate `f` at the nodes `x_i = a + i * h`.",
  "3. Weight the two endpoints by 1 and every interior node by 2, then multiply the sum by `h / 2`.",
  "",
  `The handout implements those three steps directly ${L(CIT.numericalNotes)}.`,
  "",
  `${FENCE}python`,
  "def trapezoid(f, a, b, n):",
  '    """Approximate the integral of f on [a, b] with n subintervals."""',
  "    h = (b - a) / n",
  "    total = f(a) + f(b)",
  "    for i in range(1, n):",
  "        total += 2 * f(a + i * h)",
  "    return total * h / 2",
  "",
  "",
  "print(trapezoid(lambda x: x**2, 0, 2, 4))   # 2.75",
  FENCE,
  "",
  String.raw`For $f(x) = x^2$ on $[0, 2]$ with $n = 4$ the estimate is $T_4 = 2.75$, slightly above the exact value $\frac{8}{3}$ because $x^2$ is concave up ${L(CIT.calcText512)}.`,
  "",
  "## Key Takeaway",
  "",
  String.raw`Halving $h$ cuts the Trapezoidal Rule error by about a factor of $4$, because the error bound is proportional to $\frac{1}{n^2}$ ${L(CIT.numericalNotes)}.`,
].join("\n");

const CODE_RESULTS = ["h = 0.5", "T_4 = 2.75", "exact = 8/3"];

// ---------------------------------------------------------------------------
// money: currency amounts next to real inline math
// ---------------------------------------------------------------------------

const MONEY_BODY = String.raw`## Answer

Nominal GDP rose from $18.2 trillion to $19.5 trillion, an increase of $1.3 trillion, but part of that rise is higher prices rather than more output ${L(CIT.macroText)}.

1. Nominal growth compares the two dollar figures directly.

$$g_{\text{nominal}} = \frac{19.5 - 18.2}{18.2} \approx 7.1\%$$

2. Real GDP removes the price change by dividing by the GDP deflator $P$, with the base year set to $100$ ${L(CIT.macroSlides)}.

$$\text{Real GDP} = \frac{\text{Nominal GDP}}{P} \times 100$$

3. With a deflator of $104$, real GDP in the later year is about $18.75 trillion, so real growth is close to $3.0\%$, not $7.1\%$.

A coffee that cost $4.50 last year and $4.68 this year shows the same idea at small scale: the price went up by $0.18, yet you still get one coffee ${L(CIT.macroSlides)}.

## Key Takeaway

Divide nominal GDP by the price index before comparing years, because a rise from $18.2 trillion to $19.5 trillion can be mostly inflation ${L(CIT.macroText)}.`;

// ---------------------------------------------------------------------------
// short: definitional, "## Answer" plus two sentences (25-60 words)
// ---------------------------------------------------------------------------

const SHORT_BODY = String.raw`## Answer

An improper integral is a definite integral in which a limit of integration is infinite or the integrand is unbounded on the interval. It is defined as a limit of ordinary integrals, for example $\int_1^{\infty} f(x)\,dx = \lim_{t \to \infty} \int_1^{t} f(x)\,dx$ ${L(CIT.calcText512)}.`;

// ---------------------------------------------------------------------------
// cite: eight citations, every document type, two underscore titles
// ---------------------------------------------------------------------------

const CITE_BODY = String.raw`## Answer

Integration by parts shows up across the course materials, each time as the same identity $\int u\,dv = uv - \int v\,du$ ${L(CIT.calcText261)}.

1. The textbook derives it from the product rule ${L(CIT.calcText261)} and extends it to the reduction formula for $\int x^n e^x\,dx$ ${L(CIT.calcText263)}.
2. The week 3 slides give the LIATE order for choosing $u$ ${L(CIT.week3Slides)}.
3. The lecture notes work $\int x e^x\,dx$ and $\int \ln x\,dx$ in full ${L(CIT.lecture7Notes)}.
4. Homework 4 uses it twice on $\int e^x \sin x\,dx$, where the original integral reappears ${L(CIT.hw4)}.
5. The midterm review lists it next to substitution as a technique to recognise on sight ${L(CIT.midtermReview)}.
6. The formula sheet states the definite form $\int_a^b u\,dv = \bigl[uv\bigr]_a^b - \int_a^b v\,du$ ${L(CIT.formulaSheet)}.
7. The numerical integration handout uses it to derive the Trapezoidal Rule error term ${L(CIT.numericalNotes)}.

## Key Takeaway

Every source states the same identity, so the skill that transfers is choosing $u$ and $dv$ well ${L(CIT.week3Slides)}.`;

// ---------------------------------------------------------------------------
// stress: NOT what the tutor prompt produces. A renderer torture test that
// packs in every delimiter style and Markdown construct the audit found.
// ---------------------------------------------------------------------------

const STRESS_BODY = [
  "## Answer",
  "",
  String.raw`This answer is a formatting stress test. It mixes every delimiter style the materials and older model outputs contain ${L(CIT.week3Slides)}.`,
  "",
  "### Delimiters",
  "",
  String.raw`Dollar inline $e^{i\pi} + 1 = 0$, backslash inline \( \sum_{n=1}^{\infty} \frac{(-1)^{n+1}}{n} = \ln 2 \), and a display block in backslash brackets:`,
  "",
  String.raw`\[ \int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2} \]`,
  "",
  String.raw`A display block written mid-paragraph \[ a^2 + b^2 = c^2 \] with text after it, a one-line dollar display $$\lim_{x \to 0} \frac{\sin x}{x} = 1$$ and a bare-bracket line:`,
  "",
  String.raw`[ \frac{a}{b} + \frac{c}{d} = \frac{ad + bc}{bd} ]`,
  "",
  "### Things that are not math",
  "",
  String.raw`Citation markers with underscores must stay text: ${L(CIT.week3Slides)}, ${L(CIT.hw4)}, ${L(CIT.fluidsSlides)}. Currency must stay text: it costs $5 today and $7 tomorrow. An array index like a[i_1] or x[n^2] is not a formula either.`,
  "",
  "### ASCII and Unicode math, exactly as students and the problem bank write it",
  "",
  "Evaluate  integral x e^x dx. Classify sum_{n=1}^infinity (-1)^(n+1)/n. Then integral_1^2 (1/x) dx and tan^2(x) sec^2(x).",
  "",
  "A student would type ρ v² / 2, √(2gh), Δp ≥ 0, and P₁ + ½ρv₁² = P₂ + ½ρv₂².",
  "",
  "### Invalid and oversized LaTeX",
  "",
  String.raw`Unbalanced input $\frac{1}{$ should fail quietly, and an unknown command $\notacommand{x}$ should not break the paragraph.`,
  "",
  String.raw`$$\begin{pmatrix} a_{11} & a_{12} & a_{13} & a_{14} \\ a_{21} & a_{22} & a_{23} & a_{24} \\ a_{31} & a_{32} & a_{33} & a_{34} \end{pmatrix} \begin{pmatrix} x_1 \\ x_2 \\ x_3 \\ x_4 \end{pmatrix} = \begin{pmatrix} b_1 \\ b_2 \\ b_3 \end{pmatrix}, \qquad \det(A - \lambda I) = \lambda^4 - \operatorname{tr}(A)\,\lambda^3 + \cdots + \det(A) = 0$$`,
  "",
  "### Markdown structure",
  "",
  "Text can be **bold**, *italic*, ***both***, `inline code`, ~~struck through~~, and [a link](https://openstax.org/details/books/calculus-volume-2).",
  "",
  "> A blockquote, as the model sometimes uses for a definition.",
  String.raw`> It can hold math too: $f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}$.`,
  "",
  "1. First ordered item",
  "   - nested bullet one",
  "   - nested bullet two with $x^2$",
  "2. Second ordered item",
  "   1. nested ordered item",
  "   2. another nested ordered item",
  "3. Third ordered item",
  "",
  "- [x] a finished task item",
  "- [ ] an open task item",
  "",
  "| Symbol | Meaning | Units |",
  "| --- | --- | ---: |",
  String.raw`| $\rho$ | density | kg/m³ |`,
  String.raw`| $v$ | speed | m/s |`,
  String.raw`| $P$ | pressure | Pa |`,
  "",
  `${FENCE}text`,
  "A code block with a very long line that has to scroll sideways instead of widening the bubble: 0123456789 0123456789 0123456789 0123456789 0123456789 0123456789",
  FENCE,
  "",
  "---",
  "",
  "#### A fourth-level heading",
  "",
  "A final paragraph after a horizontal rule.",
  "",
  "## Key Takeaway",
  "",
  String.raw`If this renders cleanly, ordinary answers will too ${L(CIT.week3Slides)}.`,
].join("\n");

// ---------------------------------------------------------------------------
// fluids: used for class 102 so the default answer matches the course
// ---------------------------------------------------------------------------

const FLUIDS_BODY = String.raw`## Answer

Bernoulli's equation says that along a streamline of steady, incompressible, frictionless flow the sum of pressure, kinetic and potential energy per unit volume stays constant ${L(CIT.fluidsText)}.

$$P_1 + \tfrac{1}{2}\rho v_1^2 + \rho g h_1 = P_2 + \tfrac{1}{2}\rho v_2^2 + \rho g h_2$$

1. Use continuity to relate the two speeds, because the same volume passes both sections each second ${L(CIT.fluidsSlides)}.

$$A_1 v_1 = A_2 v_2$$

2. Solve continuity for the unknown speed, $v_2 = \dfrac{A_1}{A_2}\,v_1$.
3. Substitute $v_2$ into Bernoulli's equation and solve for the unknown pressure.

$$P_2 = P_1 + \tfrac{1}{2}\rho\,\bigl(v_1^2 - v_2^2\bigr) + \rho g\,(h_1 - h_2)$$

Where the pipe narrows the fluid speeds up, so the pressure there is lower ${L(CIT.fluidsText)}.

## Key Takeaway

A narrower section means a higher speed and therefore a lower pressure, as long as the flow is steady and incompressible ${L(CIT.fluidsSlides)}.

## Check Your Understanding

If the pipe area is halved and the pipe stays level, by what factor does $\tfrac{1}{2}\rho v^2$ change?`;

// ---------------------------------------------------------------------------

/** The two fixed refusals (ai/main_ai.py). No heading, no citations. */
export const REFUSAL_NOT_FOUND = "Not found in the approved materials.";
export const REFUSAL_OFF_TOPIC = "This question is not relevant to the course scope.";

export const HOOT_ANSWERS = {
  long: {
    key: "long",
    keywords: ["derive", "derivation", "prove", "integration by parts", "by parts"],
    body: LONG_BODY,
    citations: [CIT.calcText261, CIT.week3Slides, CIT.lecture7Notes, CIT.calcText263],
  },
  steps: {
    key: "steps",
    keywords: ["how do i", "how to", "steps", "alternating", "procedure"],
    body: STEPS_BODY,
    citations: [CIT.seriesSlides, CIT.calcText512],
  },
  table: {
    key: "table",
    keywords: ["compare", "difference between", "versus", " vs ", "table"],
    body: TABLE_BODY,
    citations: [CIT.seriesSlides, CIT.calcText512],
    results: TABLE_RESULTS,
  },
  code: {
    key: "code",
    keywords: ["code", "python", "program", "trapezoid", "numerical"],
    body: CODE_BODY,
    citations: [CIT.numericalNotes, CIT.calcText512],
    results: CODE_RESULTS,
  },
  money: {
    key: "money",
    keywords: ["gdp", "inflation", "dollar", "price", "nominal", "money"],
    body: MONEY_BODY,
    citations: [CIT.macroText, CIT.macroSlides],
  },
  short: {
    key: "short",
    keywords: ["what is", "define", "definition", "meaning of"],
    body: SHORT_BODY,
    citations: [CIT.calcText512],
  },
  cite: {
    key: "cite",
    keywords: ["where", "which source", "sources", "citation", "reference"],
    body: CITE_BODY,
    citations: [
      CIT.calcText261,
      CIT.calcText263,
      CIT.week3Slides,
      CIT.lecture7Notes,
      CIT.hw4,
      CIT.midtermReview,
      CIT.formulaSheet,
      CIT.numericalNotes,
    ],
  },
  stress: {
    key: "stress",
    keywords: [],
    body: STRESS_BODY,
    citations: [CIT.week3Slides, CIT.hw4, CIT.fluidsSlides],
  },
  fluids: {
    key: "fluids",
    keywords: ["bernoulli", "pressure", "pipe", "continuity", "fluid"],
    body: FLUIDS_BODY,
    citations: [CIT.fluidsText, CIT.fluidsSlides],
  },
  notfound: { key: "notfound", keywords: [], body: REFUSAL_NOT_FOUND, citations: [], refusal: true },
  offtopic: {
    key: "offtopic",
    keywords: ["weather", "recipe", "football", "movie"],
    body: REFUSAL_OFF_TOPIC,
    citations: [],
    refusal: true,
  },
};

/**
 * Order used when a question matches no keyword: each new turn in a chat shows
 * the next formatting sample, so simply chatting walks through all of them.
 */
export const ROTATION_BY_CLASS = {
  101: ["steps", "long", "short", "table", "code", "cite"],
  102: ["fluids", "short", "table", "long", "code", "cite"],
  103: ["money", "short", "table", "steps", "cite", "long"],
  default: ["steps", "long", "short", "table", "code", "money", "cite"],
};

/** The full `answer` text: body, optional Results block, Citations line. */
export function finalAnswerText(answer, { citations = answer.citations } = {}) {
  let text = answer.body;
  if (answer.results?.length) {
    text = `${text.trimEnd()}\n\nResults:\n${answer.results.map((r) => `- ${r}`).join("\n")}`;
  }
  if (citations.length) {
    text = `${text.trimEnd()}\n\nCitations: ${citations.map((c) => c.label).join(", ")}`;
  }
  return text;
}

/** Hidden model reasoning. The UI ignores `reasoning` events by design. */
export const REASONING_DELTAS = [
  "The student is asking about a topic covered in the retrieved excerpts. ",
  "The strongest support is the textbook section and the weekly slides. ",
  "I will answer directly, then show the supporting steps with citations.",
];
