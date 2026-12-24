// Apollo named errors: `{ error_code, message, ...extra }` with the backend's
// HTTP status (ai-ta-backend/apollo/api.py handlers, apollo/errors.py
// messages, apollo/handlers/chat_stream.py for internal_error).

const ALIASES = {
  parser: "parser_could_not_extract",
  filter: "filter_rejected",
  equation: "malformed_equation",
  concept: "no_matching_concept",
  pool: "pool_exhausted",
  frozen: "session_frozen",
  grading: "coverage_grading_failed",
  entry: "kg_entry_not_found",
  problem: "problem_not_found",
  phase: "invalid_phase",
  empty: "empty_attempt",
  busy: "grading_in_progress",
  kg: "kg_unavailable",
  overflow: "context_overflow",
  resolution: "resolution_unavailable",
  audit: "transcript_audit_unavailable",
  internal: "internal_error",
  unknown: "mystery_failure",
};

export function canonicalErrorCode(code) {
  const c = String(code || "").toLowerCase().replace(/-/g, "_");
  return ALIASES[c] ?? c;
}

/** Every code the mock can raise (for README / handoff). */
export const ERROR_CODES = [
  "parser_could_not_extract",
  "filter_rejected",
  "malformed_equation",
  "no_matching_concept",
  "pool_exhausted",
  "session_frozen",
  "coverage_grading_failed",
  "kg_entry_not_found",
  "problem_not_found",
  "invalid_phase",
  "empty_attempt",
  "grading_in_progress",
  "kg_unavailable",
  "context_overflow",
  "resolution_unavailable",
  "transcript_audit_unavailable",
  "internal_error",
  "mystery_failure",
  "stages_not_enabled",
  "stage_not_available",
  "wrong_stage_route",
  "problem_already_practiced",
  "problem_required",
  "step_script_unavailable",
  "step_script_changed",
  "practice_turn_in_progress",
  "practice_turn_conflict",
  "practice_finished",
  "action_not_allowed",
  "turn_limit_reached",
  "tutor_unavailable",
  "empty_message",
  "message_too_long",
  "session_closed",
  "problem_withdrawn",
];

/** Stage codes: [status, message]. */
const STAGE_ERRORS = {
  stages_not_enabled: [409, "Stages are not on for this course."],
  stage_not_available: [409, "That stage is not available yet."],
  wrong_stage_route: [409, "This route does not serve the session's stage."],
  problem_already_practiced: [409, "This problem was already practiced with Hoot."],
  problem_required: [400, "Pick a problem to start."],
  step_script_unavailable: [409, "This problem has no practice steps yet."],
  step_script_changed: [409, "The problem changed; start it again."],
  practice_turn_in_progress: [409, "Another turn is still running."],
  practice_turn_conflict: [409, "The session changed since this page loaded."],
  practice_finished: [409, "This attempt is already finished."],
  action_not_allowed: [409, "That action is not allowed right now."],
  turn_limit_reached: [409, "This attempt reached its turn limit."],
  tutor_unavailable: [503, "Hoot is unavailable right now."],
  empty_message: [409, "The message is empty."],
  message_too_long: [409, "The message is too long."],
  session_closed: [409, "This session is closed."],
  problem_withdrawn: [409, "This problem was withdrawn."],
};

/**
 * @param {string} code  canonical or alias
 * @param {object} ctx   { utterance, sessionId, attemptId, conceptSlug, difficulty, kg, nodeId, problemId, conceptId, phase,
 *                         practice, recap, studentMessage }
 * @returns {{status:number, body:object}}
 */
export function apolloError(code, ctx = {}) {
  const c = canonicalErrorCode(code);
  const sid = ctx.sessionId ?? 9001;
  const mk = (status, message, extra = {}) => ({ status, body: { error_code: c, message, ...extra } });
  if (c in STAGE_ERRORS) {
    const extra = {};
    if (["practice_turn_conflict", "practice_finished", "action_not_allowed", "turn_limit_reached"].includes(c)) {
      extra.practice = ctx.practice ?? null;
    }
    if (c === "practice_finished") extra.recap = ctx.recap ?? null;
    if (c === "tutor_unavailable") extra.student_message = ctx.studentMessage ?? null;
    return mk(...STAGE_ERRORS[c], extra);
  }
  switch (c) {
    case "parser_could_not_extract": {
      const u = ctx.utterance || "it's like the thing from before but backwards";
      return mk(422, `Parser could not extract any entries from: '${u}'`, { utterance: u });
    }
    case "filter_rejected":
      return mk(
        422,
        "Apollo's draft was rejected by the output filter: contained out-of-allowlist term 'tabular integration'",
        { rejected_term: "tabular integration", kg: ctx.kg ?? { nodes: [], edges: [] } },
      );
    case "malformed_equation":
      return mk(422, "KG entry 'eq.ibp_formula' has malformed equation 'integral u dv = uv - - integral v du': invalid syntax", {
        entry_id: "eq.ibp_formula",
        symbolic: "integral u dv = uv - - integral v du",
        parse_error: "invalid syntax (<string>, line 1)",
      });
    case "no_matching_concept":
      return mk(409, "Apollo doesn't cover this topic yet.", {
        transcript_summary: "Student asked about Fourier series convergence.",
      });
    case "pool_exhausted":
      return mk(
        409,
        `Problem pool exhausted for cluster '${ctx.conceptSlug ?? "integration_by_parts"}' at difficulty '${ctx.difficulty ?? "hard"}'`,
        { concept_cluster_id: ctx.conceptSlug ?? "integration_by_parts", difficulty: ctx.difficulty ?? "hard" },
      );
    case "session_frozen":
      return mk(409, `Session '${sid}' is frozen; writes rejected`, { session_id: String(sid) });
    case "coverage_grading_failed":
      return mk(503, "Grading is temporarily unavailable. Please try again in a moment.", {
        stage: "topic_score",
        last_error: "TimeoutError",
      });
    case "kg_entry_not_found":
      return mk(404, `KG entry '${ctx.nodeId ?? "n0-missing"}' not found in attempt ${ctx.attemptId ?? 0}`, {
        attempt_id: ctx.attemptId ?? 0,
        node_id: ctx.nodeId ?? "n0-missing",
      });
    case "problem_not_found":
      return mk(
        404,
        `Problem '${ctx.problemId ?? "unknown_problem"}' not found in teachable pool of concept ${ctx.conceptId ?? 14}`,
        { problem_id: ctx.problemId ?? "unknown_problem", concept_id: ctx.conceptId ?? 14 },
      );
    case "invalid_phase":
      return mk(409, `cannot perform this action while session ${sid} is in phase '${ctx.phase ?? "REPORT"}'`, {
        session_id: sid,
        phase: ctx.phase ?? "REPORT",
      });
    case "empty_attempt":
      return mk(409, "There's nothing to grade yet — teach Apollo something first, then click Done.", {
        session_id: sid,
        attempt_id: ctx.attemptId ?? 0,
      });
    case "grading_in_progress":
      return mk(409, "We're still grading this attempt — give it a moment and try again.", {
        session_id: sid,
        attempt_id: ctx.attemptId ?? 0,
      });
    case "kg_unavailable":
      return mk(
        503,
        "The knowledge-graph panel is temporarily unavailable — your session is unaffected; try again shortly.",
        { stage: "read_graph", last_error: "ServiceUnavailable" },
      );
    case "context_overflow":
      return mk(503, "This session has grown too long for Apollo to keep up — please start a fresh session.", {
        tokens: 131072,
        budget: 120000,
      });
    case "resolution_unavailable":
    case "transcript_audit_unavailable":
      return mk(
        503,
        "Your grade is saved. Deeper grading is computing in the background — please try again shortly.",
        { stage: c, last_error: "TimeoutError" },
      );
    case "internal_error":
      return mk(500, "Something went wrong on Apollo's side — please try again.");
    default:
      // An error_code the UI has never heard of.
      return mk(500, `Mock error '${c}': the UI has no copy for this code, so it shows this raw message.`);
  }
}
