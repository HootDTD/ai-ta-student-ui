// LaTeX-authored Apollo problems. THESE DO NOT EXIST IN THE REAL PROBLEM BANK.
//
// Every one of the 70 real problems is ASCII pseudo-math (see
// problem-bank.generated.mjs). These fixtures show what the same surfaces look
// like once problem text is authored in LaTeX, and they cover each delimiter
// style: $...$, $$...$$ on its own line, \( ... \), \[ ... \], escaped
// currency, a Markdown table and a Markdown list inside a problem statement.
//
// Same shape as the real bank. Equation steps carry `symbolic` in the bank's
// own ASCII / SymPy style; some also carry `latex`, some do not, so the KG
// panel shows both typeset equations and raw SymPy source.

const r = String.raw;

function step(id, entry_type, content, depends_on = []) {
  const prefix = {
    equation: "eq",
    condition: "cond",
    simplification: "simp",
    definition: "def",
    variable_mapping: "var",
    procedure_step: "proc",
  }[entry_type];
  return { id, entry_type, entity_key: `${prefix}.${id}`, depends_on, content };
}

export const LATEX_PROBLEMS = [
  // -------------------------------------------------------------------------
  // integration_by_parts: sit in the same list as the real ASCII problems
  // -------------------------------------------------------------------------
  {
    id: "ibp_x_ln_x_latex",
    concept_id: "integration_by_parts",
    difficulty: "intro",
    given_values: {},
    target_unknown: "F",
    problem_text: r`Evaluate $\displaystyle\int x \ln x \, dx$.`,
    reference_solution: [
      step("liate_choice", "condition", {
        label: "LIATE choice of u and dv",
        applies_when: r`choose $u = \ln x$ because logarithms come first in LIATE, leaving $dv = x\,dx$`,
      }),
      step("ibp_formula", "equation", {
        label: "Integration by parts",
        symbolic: "integral u dv = u*v - integral v du",
        latex: r`\int u\,dv = uv - \int v\,du`,
        variables: ["u", "v"],
      }),
      step("parts_assignment", "definition", {
        concept: r`$u = \ln x$, $dv = x\,dx$`,
        meaning: r`$du = \frac{1}{x}\,dx$ and $v = \frac{x^2}{2}$`,
      }),
      step(
        "apply_parts",
        "procedure_step",
        {
          label: "Apply the parts formula",
          action: r`apply the formula: $\frac{x^2}{2}\ln x - \int \frac{x^2}{2}\cdot\frac{1}{x}\,dx$`,
          purpose: "trade the logarithm for a power of x",
          uses_equations: ["ibp_formula"],
        },
        ["parts_assignment", "ibp_formula"],
      ),
      step(
        "finish",
        "procedure_step",
        {
          label: "Integrate what is left",
          action: r`integrate $\int \frac{x}{2}\,dx = \frac{x^2}{4}$ to get $\frac{x^2}{2}\ln x - \frac{x^2}{4} + C$`,
          purpose: "produce the final antiderivative",
          uses_equations: [],
        },
        ["apply_parts"],
      ),
    ],
  },
  {
    id: "ibp_definite_x_sin_x_latex",
    concept_id: "integration_by_parts",
    difficulty: "standard",
    given_values: { lower: 0, upper: 3.141592653589793 },
    target_unknown: "I",
    // 300+ characters: the browse card truncates it at 180.
    problem_text: r`A particle moves along a line with velocity $v(t) = t \sin t$ metres per second for $0 \le t \le \pi$. Its displacement over that interval is the definite integral

$$I = \int_{0}^{\pi} t \sin t \, dt.$$

Evaluate $I$ exactly using integration by parts, state which factor you chose as $u$ and why, and explain what happens to the boundary term $\bigl[\,uv\,\bigr]_{0}^{\pi}$.`,
    reference_solution: [
      step("liate_choice", "condition", {
        label: "LIATE choice of u and dv",
        applies_when: r`$u = t$ is algebraic and $dv = \sin t\,dt$ is trigonometric, so $u$ simplifies when differentiated`,
      }),
      step("ibp_definite", "equation", {
        label: "Integration by parts (definite form)",
        symbolic: "integral_a^b u dv = [u*v]_a^b - integral_a^b v du",
        latex: r`\int_a^b u\,dv = \Bigl[\,uv\,\Bigr]_a^b - \int_a^b v\,du`,
        variables: ["u", "v", "a", "b"],
      }),
      step("parts_assignment", "definition", {
        concept: "u = t, dv = sin(t) dt",
        meaning: "du = dt and v = -cos(t)",
      }),
      step(
        "boundary_term",
        "procedure_step",
        {
          label: "Evaluate the boundary term",
          action: "evaluate [-t cos(t)] from 0 to pi, which gives pi",
          purpose: "the boundary term carries the whole answer here",
          uses_equations: ["ibp_definite"],
        },
        ["parts_assignment", "ibp_definite"],
      ),
      step(
        "remaining_integral",
        "procedure_step",
        {
          label: "Evaluate the remaining integral",
          action: "integrate cos(t) from 0 to pi to get sin(pi) - sin(0) = 0",
          purpose: "show the leftover integral contributes nothing",
          uses_equations: [],
        },
        ["boundary_term"],
      ),
      step("result", "equation", {
        label: "Result",
        symbolic: "I - pi",
        variables: ["I"],
      }),
    ],
  },

  // -------------------------------------------------------------------------
  // taylor_maclaurin_series: a concept that exists only as LaTeX
  // -------------------------------------------------------------------------
  {
    id: "taylor_maclaurin_e_x",
    concept_id: "taylor_maclaurin_series",
    difficulty: "intro",
    given_values: {},
    target_unknown: "series",
    problem_text: r`Find the Maclaurin series of $f(x) = e^{x}$ and state its radius of convergence $R$.`,
    reference_solution: [
      step("maclaurin_definition", "equation", {
        label: "Maclaurin series",
        symbolic: "f(x) = sum_{n=0}^infinity f^(n)(0)/n! * x^n",
        latex: r`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(0)}{n!}\,x^{n}`,
        variables: ["f", "n", "x"],
      }),
      step("derivatives_at_zero", "definition", {
        concept: "derivatives of e^x at 0",
        meaning: "every derivative of e^x is e^x, so f^(n)(0) = 1 for all n",
      }),
      step(
        "substitute_coefficients",
        "procedure_step",
        {
          label: "Substitute the coefficients",
          action: "substitute f^(n)(0) = 1 to get sum_{n=0}^infinity x^n/n!",
          purpose: "write the series explicitly",
          uses_equations: ["maclaurin_definition"],
        },
        ["maclaurin_definition", "derivatives_at_zero"],
      ),
      step(
        "ratio_test_radius",
        "procedure_step",
        {
          label: "Find the radius with the Ratio Test",
          action: "compute lim |x|/(n + 1) = 0 for every x, so R = infinity",
          purpose: "show the series converges for all real x",
          uses_equations: [],
        },
        ["substitute_coefficients"],
      ),
      step("result_series", "equation", {
        label: "Series for e^x",
        symbolic: "exp(x) - Sum(x**n/factorial(n), (n, 0, oo))",
        variables: ["x", "n"],
      }),
    ],
  },
  {
    id: "taylor_maclaurin_sin_x",
    concept_id: "taylor_maclaurin_series",
    difficulty: "intro",
    given_values: {},
    target_unknown: "P5",
    // Backslash-paren delimiters, as OCR'd textbook problems arrive.
    problem_text: r`Find the Maclaurin polynomial \( P_5(x) \) of \( f(x) = \sin x \), and use it to estimate \( \sin(0.1) \).`,
    reference_solution: [
      step("maclaurin_definition", "equation", {
        label: "Maclaurin series",
        symbolic: "f(x) = sum_{n=0}^infinity f^(n)(0)/n! * x^n",
        latex: r`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(0)}{n!}\,x^{n}`,
        variables: ["f", "n", "x"],
      }),
      step("derivative_cycle", "condition", {
        label: "Derivatives repeat every four steps",
        applies_when: "the derivatives of sin x cycle through sin, cos, -sin, -cos, so at 0 they are 0, 1, 0, -1",
      }),
      step(
        "odd_terms_only",
        "simplification",
        {
          label: "Only odd powers survive",
          applies_when: "every even-order derivative of sin x is 0 at x = 0",
          transformation: "keep only the x, x^3 and x^5 terms",
        },
        ["derivative_cycle"],
      ),
      step("result_polynomial", "equation", {
        label: "Fifth-degree polynomial",
        symbolic: "P5 - (x - x**3/6 + x**5/120)",
        latex: r`P_5(x) = x - \frac{x^{3}}{3!} + \frac{x^{5}}{5!}`,
        variables: ["P5", "x"],
      }),
      step(
        "estimate",
        "procedure_step",
        {
          label: "Estimate sin(0.1)",
          action: "substitute x = 0.1 into P5 to get approximately 0.0998334",
          purpose: "use the polynomial as an approximation near 0",
          uses_equations: ["result_polynomial"],
        },
        ["result_polynomial"],
      ),
    ],
  },
  {
    id: "taylor_ln_x_about_1",
    concept_id: "taylor_maclaurin_series",
    difficulty: "standard",
    given_values: { a: 1 },
    target_unknown: "c_n",
    // Display math on its own line inside the statement.
    problem_text: r`Find the Taylor series of $f(x) = \ln x$ centered at $a = 1$, written in the form

$$\ln x = \sum_{n=1}^{\infty} c_n\,(x-1)^{n}.$$

Give a formula for $c_n$ and the interval of convergence.`,
    reference_solution: [
      step("taylor_definition", "equation", {
        label: "Taylor series about a",
        symbolic: "f(x) = sum_{n=0}^infinity f^(n)(a)/n! * (x - a)^n",
        latex: r`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(a)}{n!}\,(x-a)^{n}`,
        variables: ["f", "a", "n", "x"],
      }),
      step("nth_derivative", "definition", {
        concept: "nth derivative of ln x",
        meaning: "for n >= 1 the nth derivative is (-1)^(n-1) (n-1)! / x^n, which equals (-1)^(n-1) (n-1)! at x = 1",
      }),
      step("coefficient_formula", "equation", {
        label: "Coefficient formula",
        symbolic: "c_n - (-1)**(n - 1)/n",
        latex: r`c_n = \frac{(-1)^{n-1}}{n}`,
        variables: ["c_n", "n"],
      }),
      step(
        "ratio_test_interval",
        "procedure_step",
        {
          label: "Find the open interval with the Ratio Test",
          action: "the ratio test gives |x - 1| < 1, so the series converges on (0, 2)",
          purpose: "locate the radius of convergence R = 1",
          uses_equations: ["coefficient_formula"],
        },
        ["coefficient_formula"],
      ),
      step(
        "endpoints",
        "procedure_step",
        {
          label: "Check the endpoints",
          action: "at x = 2 the alternating harmonic series converges; at x = 0 the harmonic series diverges; the interval is (0, 2]",
          purpose: "decide which endpoints belong to the interval",
          uses_equations: [],
        },
        ["ratio_test_interval"],
      ),
    ],
  },
  {
    id: "taylor_remainder_cos",
    concept_id: "taylor_maclaurin_series",
    difficulty: "standard",
    given_values: { x: 0.2, n: 3 },
    target_unknown: "bound",
    // Backslash-bracket display math in the middle of a sentence.
    problem_text: r`Use Taylor's inequality \[ \lvert R_n(x) \rvert \le \frac{M}{(n+1)!}\,\lvert x-a \rvert^{\,n+1} \] to bound the error when $\cos(0.2)$ is approximated by the Maclaurin polynomial $1 - \dfrac{x^{2}}{2}$. Treat the polynomial as $P_3$ (its $x^3$ coefficient is zero) and justify your choice of $M$.`,
    reference_solution: [
      step("taylor_inequality", "equation", {
        label: "Taylor's inequality",
        symbolic: "R - M*Abs(x - a)**(n + 1)/factorial(n + 1)",
        variables: ["R", "M", "x", "a", "n"],
      }),
      step("choose_degree", "condition", {
        label: "Treat the polynomial as degree 3",
        applies_when: "the x^3 coefficient of cos x is zero, so 1 - x^2/2 equals P_3 and the bound may use n = 3",
      }),
      step("bound_on_derivative", "definition", {
        concept: "M",
        meaning: "an upper bound on |f''''(x)| = |cos x|, so M = 1 works on any interval",
      }),
      step(
        "substitute",
        "procedure_step",
        {
          label: "Substitute into the inequality",
          action: "substitute M = 1, n = 3 and x = 0.2 to get 0.2^4 / 4! = 0.0000667",
          purpose: "turn the inequality into a number",
          uses_equations: ["taylor_inequality"],
        },
        ["taylor_inequality", "choose_degree", "bound_on_derivative"],
      ),
    ],
  },
  {
    id: "taylor_binomial_sqrt",
    concept_id: "taylor_maclaurin_series",
    difficulty: "hard",
    given_values: { k: 0.5 },
    target_unknown: "series",
    problem_text: r`Use the binomial series

$$(1+x)^{k} = \sum_{n=0}^{\infty} \binom{k}{n} x^{n}, \qquad \binom{k}{n} = \frac{k(k-1)(k-2)\cdots(k-n+1)}{n!},$$

to write out the first four nonzero terms of $\sqrt{1+x}$, then use them to approximate $\sqrt{1.1}$ to four decimal places. For which $x$ is the expansion valid?`,
    reference_solution: [
      step("binomial_series", "equation", {
        label: "Binomial series",
        symbolic: "(1 + x)^k = sum_{n=0}^infinity C(k, n) x^n",
        latex: r`(1+x)^{k} = \sum_{n=0}^{\infty} \binom{k}{n} x^{n}`,
        variables: ["k", "n", "x"],
      }),
      step("set_k", "variable_mapping", { term: "the exponent of a square root", symbol: "k = 1/2" }),
      step(
        "compute_coefficients",
        "procedure_step",
        {
          label: "Compute the first four coefficients",
          action: "compute C(1/2, n) for n = 0..3: 1, 1/2, -1/8, 1/16",
          purpose: "turn the general formula into explicit terms",
          uses_equations: ["binomial_series"],
        },
        ["binomial_series", "set_k"],
      ),
      step("result_expansion", "equation", {
        label: "Expansion of sqrt(1 + x)",
        symbolic: "sqrt(1 + x) - (1 + x/2 - x**2/8 + x**3/16)",
        latex: r`\sqrt{1+x} \approx 1 + \frac{x}{2} - \frac{x^{2}}{8} + \frac{x^{3}}{16}`,
        variables: ["x"],
      }),
      step(
        "approximate",
        "procedure_step",
        {
          label: "Approximate sqrt(1.1)",
          action: "substitute x = 0.1 to get 1 + 0.05 - 0.00125 + 0.0000625 = 1.0488",
          purpose: "use the truncated series numerically",
          uses_equations: ["result_expansion"],
        },
        ["result_expansion"],
      ),
      step("validity", "condition", {
        label: "Where the expansion is valid",
        applies_when: "the binomial series converges for |x| < 1 when k is not a non-negative integer",
      }),
    ],
  },

  // -------------------------------------------------------------------------
  // integrals_exponential_logarithmic: 48-character concept name
  // -------------------------------------------------------------------------
  {
    id: "explog_definite_e_2x",
    concept_id: "integrals_exponential_logarithmic",
    difficulty: "intro",
    given_values: { a: 0, b: 1 },
    target_unknown: "I",
    problem_text: r`Evaluate $\int_{0}^{1} e^{2x}\,dx$ and give the answer both exactly and to three decimal places.`,
    reference_solution: [
      step("exp_antiderivative", "equation", {
        label: "Antiderivative of e^(kx)",
        symbolic: "integral e^(k x) dx = e^(k x)/k + C",
        latex: r`\int e^{kx}\,dx = \frac{e^{kx}}{k} + C`,
        variables: ["k", "x"],
      }),
      step("set_k", "variable_mapping", { term: "the coefficient of x in the exponent", symbol: "k = 2" }),
      step(
        "evaluate_limits",
        "procedure_step",
        {
          label: "Evaluate at the limits",
          action: "evaluate e^(2x)/2 from 0 to 1 to get (e^2 - 1)/2",
          purpose: "apply the Fundamental Theorem of Calculus",
          uses_equations: ["exp_antiderivative"],
        },
        ["exp_antiderivative", "set_k"],
      ),
      step("result", "equation", {
        label: "Result",
        symbolic: "I - (exp(2) - 1)/2",
        variables: ["I"],
      }),
    ],
  },
  {
    id: "explog_two_parts_list",
    concept_id: "integrals_exponential_logarithmic",
    difficulty: "standard",
    given_values: {},
    target_unknown: "F",
    // A Markdown list and bold text inside a problem statement.
    problem_text: r`Let $f(x) = \dfrac{x}{x^{2}+1}$.

1. Find $\displaystyle\int f(x)\,dx$ using the substitution $u = x^{2}+1$.
2. Explain why the answer is $\tfrac{1}{2}\ln(x^{2}+1) + C$ and **not** $\tfrac{1}{2}\ln\lvert x^{2}+1\rvert + C$ with the absolute value bars left in.`,
    reference_solution: [
      step("substitution", "definition", {
        concept: "u = x^2 + 1",
        meaning: "du = 2x dx, so x dx = du/2",
      }),
      step("log_antiderivative", "equation", {
        label: "Antiderivative of 1/u",
        symbolic: "integral 1/u du = ln|u| + C",
        latex: r`\int \frac{1}{u}\,du = \ln\lvert u\rvert + C`,
        variables: ["u"],
      }),
      step(
        "rewrite_and_integrate",
        "procedure_step",
        {
          label: "Rewrite in u and integrate",
          action: "rewrite as (1/2) integral 1/u du = (1/2) ln|u| + C",
          purpose: "reduce the integrand to 1/u",
          uses_equations: ["log_antiderivative"],
        },
        ["substitution", "log_antiderivative"],
      ),
      step(
        "drop_absolute_value",
        "simplification",
        {
          label: "Drop the absolute value",
          applies_when: "x^2 + 1 > 0 for every real x",
          transformation: "ln|x^2 + 1| = ln(x^2 + 1)",
        },
        ["rewrite_and_integrate"],
      ),
    ],
  },

  // -------------------------------------------------------------------------
  // bernoulli_principle: a Markdown table of givens inside the statement
  // -------------------------------------------------------------------------
  {
    id: "bernoulli_venturi_latex",
    concept_id: "bernoulli_principle",
    difficulty: "standard",
    given_values: { A1: 0.03, A2: 0.01, v1: 1.2, rho: 1000 },
    target_unknown: "dP",
    problem_text: r`Water flows through a horizontal Venturi meter. The measured quantities are:

| Quantity | Symbol | Value |
| :--- | :---: | ---: |
| Inlet area | $A_1$ | $0.03\ \mathrm{m^2}$ |
| Throat area | $A_2$ | $0.01\ \mathrm{m^2}$ |
| Inlet speed | $v_1$ | $1.2\ \mathrm{m/s}$ |
| Density | $\rho$ | $1000\ \mathrm{kg/m^3}$ |

Find the pressure drop $\Delta P = P_1 - P_2$ between the inlet and the throat.`,
    reference_solution: [
      step("incompressibility", "condition", {
        label: "Incompressibility assumption",
        applies_when: "density is constant",
      }),
      step(
        "continuity",
        "equation",
        {
          label: "Continuity (for incompressible flow)",
          symbolic: "A1*v1 - A2*v2",
          latex: r`A_1 v_1 = A_2 v_2`,
          variables: ["A1", "v1", "A2", "v2"],
        },
        ["incompressibility"],
      ),
      step(
        "bernoulli_horizontal",
        "equation",
        {
          label: "Bernoulli's equation (horizontal)",
          symbolic: "P1 + Rational(1,2)*rho*v1**2 - (P2 + Rational(1,2)*rho*v2**2)",
          variables: ["P1", "rho", "v1", "P2", "v2"],
        },
        ["incompressibility"],
      ),
      step(
        "level_pipe",
        "simplification",
        {
          label: "Level pipe",
          applies_when: "both sections are at the same elevation, h1 = h2",
          transformation: "the rho*g*h terms cancel",
        },
        ["bernoulli_horizontal"],
      ),
      step(
        "solve_v2",
        "procedure_step",
        {
          label: "Solve continuity for the throat speed",
          action: "use continuity with A1 = 0.03, v1 = 1.2 and A2 = 0.01 to get v2 = 3.6 m/s",
          purpose: "obtain the throat speed needed in Bernoulli's equation",
          uses_equations: ["continuity"],
        },
        ["continuity"],
      ),
      step(
        "solve_dp",
        "procedure_step",
        {
          label: "Solve for the pressure drop",
          action: "substitute v1 and v2 into Bernoulli's equation: dP = (1/2)*1000*(3.6^2 - 1.2^2) = 5760 Pa",
          purpose: "turn the speed increase into a pressure drop",
          uses_equations: ["bernoulli_horizontal"],
        },
        ["bernoulli_horizontal", "solve_v2", "level_pipe"],
      ),
    ],
  },

  // -------------------------------------------------------------------------
  // nominal_vs_real_gdp: escaped currency next to real math
  // -------------------------------------------------------------------------
  {
    id: "gdp_growth_rate_latex",
    concept_id: "nominal_vs_real_gdp",
    difficulty: "standard",
    given_values: { Y0: 18.2, Y1: 19.5, P0: 100, P1: 104 },
    target_unknown: "g_real",
    problem_text: r`Nominal GDP rose from \$18.2 trillion to \$19.5 trillion while the GDP deflator rose from $P_0 = 100$ to $P_1 = 104$. Using

$$\text{Real GDP} = \frac{\text{Nominal GDP}}{P} \times 100,$$

compute real GDP in the later year and the real growth rate $g = \dfrac{Y_1^{\text{real}} - Y_0^{\text{real}}}{Y_0^{\text{real}}}$. Is most of the \$1.3 trillion increase real growth or inflation?`,
    reference_solution: [
      step("real_gdp_definition", "equation", {
        label: "Real GDP from the deflator",
        symbolic: "realGDP - nomGDP/PI*100",
        latex: r`\text{Real GDP} = \frac{\text{Nominal GDP}}{P} \times 100`,
        variables: ["realGDP", "nomGDP", "PI"],
      }),
      step("base_year", "condition", {
        label: "Base year",
        applies_when: "the deflator equals 100 in the base year, so real and nominal GDP coincide there",
      }),
      step(
        "deflate_later_year",
        "procedure_step",
        {
          label: "Deflate the later year",
          action: "divide 19.5 by 104 and multiply by 100 to get real GDP of about 18.75 trillion",
          purpose: "express the later year in base-year dollars",
          uses_equations: ["real_gdp_definition"],
        },
        ["real_gdp_definition", "base_year"],
      ),
      step(
        "growth_rate",
        "procedure_step",
        {
          label: "Compute the real growth rate",
          action: "compute (18.75 - 18.2)/18.2, which is about 3.0 percent",
          purpose: "compare real output across the two years",
          uses_equations: [],
        },
        ["deflate_later_year"],
      ),
      step("interpretation", "definition", {
        concept: "real growth versus inflation",
        meaning: "about 0.55 trillion of the 1.3 trillion rise is real growth; the rest is higher prices",
      }),
    ],
  },
];
