// Knowledge-graph ("Apollo's understanding") fixtures.
//
// Node shape (ai-ta-backend/apollo/ontology/nodes.py):
//   { node_id, attempt_id, source, parser_confidence, status, student_belief,
//     entity_key, node_type, content }
// content per type:
//   equation          { symbolic, label, variables[], latex? }
//   condition         { applies_when, label }
//   simplification    { applies_when, transformation }
//   definition        { concept, meaning }
//   variable_mapping  { term, symbol }
//   procedure_step    { action, purpose }
// Edge: { edge_type, from_node_id, to_node_id, attempt_id, source,
//         from_node_type, to_node_type, provenance }
//
// NOTE on `latex`: the backend computes a `latex` field for parseable SymPy
// equations and pydantic then drops it (research/_critic.md C1), so production
// payloads have no `latex`. The mock sends it on the LaTeX-authored problems
// and on a few hand-written nodes so both renderer paths can be looked at.

const CONFIDENCES = [0.95, 0.88, 0.65, 0.92, 0.3, 0.81];

function contentFor(step) {
  const c = step.content || {};
  switch (step.entry_type) {
    case "equation": {
      const out = { symbolic: c.symbolic ?? "", label: c.label ?? step.id, variables: c.variables ?? [] };
      if (c.latex) out.latex = c.latex;
      return out;
    }
    case "condition":
      return { applies_when: c.applies_when ?? "", label: c.label ?? step.id };
    case "simplification":
      return { applies_when: c.applies_when ?? "", transformation: c.transformation ?? "" };
    case "definition":
      return { concept: c.concept ?? "", meaning: c.meaning ?? "" };
    case "variable_mapping":
      return { term: c.term ?? "", symbol: c.symbol ?? "" };
    case "procedure_step":
      return { action: c.action ?? "", purpose: c.purpose ?? "" };
    default:
      return { ...c };
  }
}

export function nodeId(attemptId, stepId) {
  return `n${attemptId}-${stepId}`;
}

/** One KG node from a reference-solution step. */
export function nodeFromStep(step, attemptId, i = 0) {
  return {
    node_id: nodeId(attemptId, step.id),
    attempt_id: attemptId,
    source: "parser",
    parser_confidence: CONFIDENCES[i % CONFIDENCES.length],
    status: "ACCEPTED",
    student_belief: null,
    entity_key: step.entity_key,
    node_type: step.entry_type,
    content: contentFor(step),
  };
}

/** Variable mappings synthesised from `given_values` (the bank has none). */
export function variableMappingSteps(problem) {
  const given = Object.entries(problem?.given_values ?? {});
  return given.slice(0, 3).map(([sym, value]) => ({
    id: `var_${sym}`,
    entry_type: "variable_mapping",
    entity_key: `var.${sym}`,
    depends_on: [],
    content: { term: `the given value ${value}`, symbol: sym },
  }));
}

/** The order in which a session reveals reference steps as the student teaches. */
export function teachingSteps(problem) {
  const ref = problem?.reference_solution ?? [];
  return [...variableMappingSteps(problem), ...ref];
}

/** Rebuild edges over whatever nodes are present. */
export function buildEdges(nodes, attemptId, steps) {
  const present = new Map(nodes.map((n) => [n.node_id, n]));
  const edges = [];
  const add = (type, fromStep, toStep) => {
    const from = present.get(nodeId(attemptId, fromStep));
    const to = present.get(nodeId(attemptId, toStep));
    if (!from || !to) return;
    edges.push({
      edge_type: type,
      from_node_id: from.node_id,
      to_node_id: to.node_id,
      attempt_id: attemptId,
      source: "parser",
      from_node_type: from.node_type,
      to_node_type: to.node_type,
      provenance: null,
    });
  };
  const procs = steps
    .filter((s) => s.entry_type === "procedure_step")
    .sort((a, b) => (a.content?.order ?? 0) - (b.content?.order ?? 0));
  for (let i = 1; i < procs.length; i += 1) add("PRECEDES", procs[i - 1].id, procs[i].id);
  for (const s of steps) {
    for (const eq of s.content?.uses_equations ?? []) add("USES", s.id, eq);
    for (const dep of s.depends_on ?? []) {
      if (!(s.content?.uses_equations ?? []).includes(dep)) add("DEPENDS_ON", s.id, dep);
    }
  }
  return edges;
}

/** Graded topics for a problem: up to five reference entries (not var maps). */
export function topicsFor(problem) {
  const ref = problem?.reference_solution ?? [];
  const pick = [
    ...ref.filter((s) => s.entry_type !== "procedure_step"),
    ...ref.filter((s) => s.entry_type === "procedure_step"),
  ].slice(0, 5);
  return pick.map((s) => ({
    step_id: s.id,
    canonical_key: s.entity_key,
    display_name: s.content?.label || s.content?.concept || s.entity_key,
    reference_text:
      s.content?.latex ? `$${s.content.latex}$` : s.content?.symbolic || s.content?.applies_when || s.content?.meaning || s.content?.action || "",
  }));
}

/**
 * Extra hand-written nodes for the populated KG fixture (session 9002): every
 * node type, equations with and without `latex` (one in SymPy `Rational`
 * syntax), every status, and confidence 0.95 / 0.65 / 0.3.
 */
export function showcaseNodes(attemptId) {
  const base = (id, node_type, content, extra = {}) => ({
    node_id: nodeId(attemptId, id),
    attempt_id: attemptId,
    source: "parser",
    parser_confidence: 0.95,
    status: "ACCEPTED",
    student_belief: null,
    entity_key: `x.${id}`,
    node_type,
    content,
    ...extra,
  });
  return [
    base("eq_with_latex", "equation", {
      symbolic: "x*exp(x) - exp(x) - F",
      label: "Antiderivative after one pass",
      variables: ["x", "F"],
      latex: String.raw`F = x e^{x} - e^{x} + C`,
    }),
    base(
      "eq_sympy_rational",
      "equation",
      {
        symbolic: "Integral(x**2*exp(x), x) - (x**2*exp(x) - 2*Integral(x*exp(x), x)) + Rational(1,2)*0",
        label: "Reduction step for x^2 e^x",
        variables: ["x"],
      },
      { parser_confidence: 0.65 },
    ),
    base(
      "simp_factor",
      "simplification",
      { applies_when: "both terms share a factor of e^x", transformation: "x e^x - e^x = (x - 1) e^x" },
      { parser_confidence: 0.3 },
    ),
    base(
      "var_u",
      "variable_mapping",
      { term: "the algebraic factor we differentiate", symbol: "u = x" },
      { status: "DUAL", student_belief: "u is the part that gets simpler when you take its derivative" },
    ),
    base(
      "def_dv",
      "definition",
      { concept: "dv", meaning: "the factor we integrate, here e^x dx, so v = e^x" },
      { status: "DISPUTED", parser_confidence: 0.65 },
    ),
    base(
      "cond_check",
      "condition",
      { applies_when: "differentiate the answer and compare with the integrand", label: "Check by differentiating" },
      { status: "DUAL", student_belief: null, parser_confidence: 0.3 },
    ),
  ];
}
