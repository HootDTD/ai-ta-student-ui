// Apollo concept catalogue, problem lookup and the browse-list grades.
//
// GET /apollo/concepts  -> { concepts: [{ concept_id, slug, display_name }] }
//                          (ai-ta-backend/apollo/api.py)
// GET /apollo/problems  -> { problems: [{ id, difficulty, problem_text,
//                          attempted, grade: {score, letter, band, feedback} | null }] }
//                          (apollo/handlers/browse.py)
//
// Problems are the real authored bank (problem-bank.generated.mjs, ASCII
// pseudo-math, verbatim) plus the LaTeX-authored set (apollo-latex-problems.mjs).

import { PROBLEM_BANK } from "./problem-bank.generated.mjs";
import { LATEX_PROBLEMS } from "./apollo-latex-problems.mjs";

const r = String.raw;

/** Stable numeric concept ids (the backend's concept_id is an integer). */
const CONCEPT_META = {
  alternating_series: { id: 11, name: "Alternating Series" },
  comparison_tests: { id: 12, name: "Comparison Tests" },
  improper_integrals: { id: 13, name: "Improper Integrals" },
  integration_by_parts: { id: 14, name: "Integration by Parts" },
  // 51 characters: exercises long concept names in the sidebar.
  numerical_integration: { id: 15, name: "Numerical Integration: Trapezoid and Simpson's Rule" },
  partial_fractions: { id: 16, name: "Partial Fractions" },
  ratio_root_tests: { id: 17, name: "Ratio and Root Tests" },
  trigonometric_integrals: { id: 18, name: "Trigonometric Integrals" },
  trigonometric_substitution: { id: 19, name: "Trigonometric Substitution" },
  u_substitution: { id: 20, name: "u-Substitution" },
  // LaTeX-only concepts (not in the real bank).
  taylor_maclaurin_series: { id: 21, name: "Taylor and Maclaurin Series" },
  integrals_exponential_logarithmic: { id: 22, name: "Integrals of Exponential and Log Functions" },
  bernoulli_principle: { id: 31, name: "Bernoulli's Principle" },
  gdp_components: { id: 41, name: "GDP Components" },
  nominal_vs_real_gdp: { id: 42, name: "Nominal vs. Real GDP" },
};

const CALC = [
  "alternating_series",
  "comparison_tests",
  "improper_integrals",
  "integration_by_parts",
  "numerical_integration",
  "partial_fractions",
  "ratio_root_tests",
  "trigonometric_integrals",
  "trigonometric_substitution",
  "u_substitution",
  "taylor_maclaurin_series",
  "integrals_exponential_logarithmic",
];

/** Concept slugs teachable in each class. 105 has none; 199 answers 403. */
export const CLASS_CONCEPTS = {
  101: CALC,
  102: ["bernoulli_principle"],
  103: ["gdp_components", "nominal_vs_real_gdp"],
  104: CALC,
  105: [],
};

/** Classes whose every /apollo/* call is forbidden. */
export const FORBIDDEN_CLASSES = new Set([199]);

const PROBLEMS_BY_CONCEPT = new Map();
const PROBLEM_BY_ID = new Map();
const MISCONCEPTIONS_BY_CONCEPT = new Map();

for (const subject of PROBLEM_BANK) {
  for (const concept of subject.concepts) {
    PROBLEMS_BY_CONCEPT.set(concept.slug, [...concept.problems]);
    MISCONCEPTIONS_BY_CONCEPT.set(concept.slug, concept.misconceptions || []);
    for (const p of concept.problems) PROBLEM_BY_ID.set(p.id, { ...p, authored: "ascii" });
  }
}
for (const p of LATEX_PROBLEMS) {
  const list = PROBLEMS_BY_CONCEPT.get(p.concept_id) ?? [];
  list.push(p);
  PROBLEMS_BY_CONCEPT.set(p.concept_id, list);
  PROBLEM_BY_ID.set(p.id, { ...p, authored: "latex" });
}

export function conceptBySlug(slug) {
  const meta = CONCEPT_META[slug];
  return meta ? { concept_id: meta.id, slug, display_name: meta.name } : null;
}

export function conceptById(id) {
  const n = Number(id);
  for (const [slug, meta] of Object.entries(CONCEPT_META)) {
    if (meta.id === n) return { concept_id: meta.id, slug, display_name: meta.name };
  }
  return null;
}

export function conceptsForClass(classId) {
  return (CLASS_CONCEPTS[classId] ?? []).map(conceptBySlug).filter(Boolean);
}

export function problemsForConcept(slug) {
  return PROBLEMS_BY_CONCEPT.get(slug) ?? [];
}

export function problemById(id) {
  return PROBLEM_BY_ID.get(id) ?? null;
}

export function misconceptionsFor(slug) {
  return MISCONCEPTIONS_BY_CONCEPT.get(slug) ?? [];
}

/** Wire `Problem` (no reference solution). */
export function publicProblem(p) {
  if (!p) return null;
  return {
    id: p.id,
    concept_id: p.concept_id,
    difficulty: p.difficulty,
    problem_text: p.problem_text,
    given_values: p.given_values ?? {},
    target_unknown: p.target_unknown ?? "",
  };
}

// ---------------------------------------------------------------------------
// Browse-list grades for personas with history.
//
// Keyed by "<concept slug>#<index in that concept's list>" so every card
// variant the browse list supports shows up under Integration by Parts and
// Alternating Series. Scores are backend data only; the UI must render bands.
// ---------------------------------------------------------------------------

const FEEDBACK_ADVANCED = r`You picked $u = x$ and $dv = e^x\,dx$ for the right reason — the algebraic factor gets simpler when you differentiate it — and you said so out loud before Apollo asked.

Your final line, $\int x e^x\,dx = (x - 1)e^x + C$, was checked by differentiating, which is exactly the habit that catches sign slips.`;

const FEEDBACK_INTERMEDIATE = r`You set up the parts formula correctly:

$$\int u\,dv = uv - \int v\,du$$

but the second application lost a sign, so $-\int 2x e^x\,dx$ became $+2x e^x$. Re-derive that line slowly, and say why the minus sign carries through both passes.`;

const FEEDBACK_BEGINNER = `Apollo never heard which factor you wanted to be u, so it could not follow the rest.

Start by naming u and dv and why (LIATE), then apply integral u dv = uv - integral v du once before trying the second pass. The total of $10 to $20 worth of extra steps is worth it.`;

const FEEDBACK_ALT_ADVANCED = r`Clean classification: you showed $\sum (-1)^{n+1}/n$ converges by the Alternating Series Test and that $\sum 1/n$ diverges, so the series is *conditionally* convergent.`;

const GRADES = {
  "integration_by_parts#0": { score: 92, letter: "A-", band: "advanced", feedback: FEEDBACK_ADVANCED },
  "integration_by_parts#1": { score: 63, letter: "C", band: "intermediate", feedback: FEEDBACK_INTERMEDIATE },
  "integration_by_parts#2": { score: 22, letter: "F", band: "beginner", feedback: FEEDBACK_BEGINNER },
  // A band with no feedback: the chip is not clickable.
  "integration_by_parts#3": { score: 88, letter: "B+", band: "advanced", feedback: null },
  // Legacy pre-band payload: the client derives the band from the score.
  "integration_by_parts#4": { score: 84.6, letter: "B" },
  // Letter but no score and no band: must read "Tried", never the letter.
  "integration_by_parts#5": { score: null, letter: "B", band: null },
  // Attempted with no grade yet.
  "integration_by_parts#6": null,
  "alternating_series#0": { score: 95, letter: "A", band: "advanced", feedback: FEEDBACK_ALT_ADVANCED },
  "alternating_series#2": { score: 49, letter: "F", band: "beginner", feedback: FEEDBACK_BEGINNER },
  "bernoulli_principle#0": { score: 71, letter: "C+", band: "intermediate", feedback: FEEDBACK_INTERMEDIATE },
};

/** `{ attempted, grade }` for one card, or null when never attempted. */
export function seededGrade(slug, index) {
  const key = `${slug}#${index}`;
  if (!(key in GRADES)) return null;
  const g = GRADES[key];
  return { attempted: true, grade: g ? { feedback: null, ...g } : null };
}

/** Same lookup by problem id (used when a seeded grade must survive Done). */
export function seededGradeForProblem(problemId) {
  const p = problemById(problemId);
  if (!p) return null;
  const idx = problemsForConcept(p.concept_id).findIndex((x) => x.id === problemId);
  return idx < 0 ? null : seededGrade(p.concept_id, idx);
}
