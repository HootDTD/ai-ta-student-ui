// Exam endpoints (stage 5). These win over APOLLO_ROUTES in mock-backend.mjs,
// but do not add a /done route here: the Done handler calls `examDone`.
//
// Done outcome: MOCK_DONE or /__mock/set?done=<profile | fail | error:<code>>,
// default "intermediate". The wait is MOCK_GRADE or /__mock/set?grade=…

import { apolloError, canonicalErrorCode } from "../lib/apollo-errors.mjs";
import { config, scaled } from "../lib/config.mjs";
import { delay, readJson, sendJson } from "../lib/http.mjs";
import { SESSION_PATH, loadSession, pushMessage, sendErr, studentTurns } from "../lib/apollo-session.mjs";
import { student } from "../lib/state.mjs";
import { sleep } from "../lib/util.mjs";
import { conceptBySlug, problemById } from "../fixtures/apollo-catalog.mjs";
import { buildExamDone, examReport, examResult } from "../fixtures/apollo-exam.mjs";
import { DONE_PROFILES } from "../fixtures/done-reports.mjs";

const MAX_MESSAGE = 8000;
const MAX_ATTEMPT = 24000;
const EMPTY_TEXT = "There's nothing to grade yet. Write your explanation first, then submit.";

/** Why the message cannot be taken, or null. */
function refusal(sess, text) {
  if (!text.trim()) return "empty_message";
  if (text.length > MAX_MESSAGE) return "message_too_long";
  if (sess.stage !== 5) return "wrong_stage_route";
  if (sess.status === "ended") return "session_closed";
  if (sess.exam.state !== "writing") return "session_frozen";
  const total = sess.messages.reduce((n, m) => n + m.content.length, text.length);
  return total > MAX_ATTEMPT ? "message_too_long" : null;
}

async function examMessage(ctx, id) {
  const sess = await loadSession(ctx, id);
  if (!sess) return;
  const text = String((await readJson(ctx.req)).message ?? "");
  await delay(400);
  const code = refusal(sess, text);
  if (code) return sendErr(ctx.res, apolloError(code, { sessionId: sess.id }));
  pushMessage(sess, { role: "student", content: text });
  const { turn_index } = sess.messages.at(-1);
  // The id the snapshot gives the same row.
  const message = { id: sess.id * 1000 + turn_index, turn_index, content: text };
  return sendJson(ctx.res, 200, { received: true, message });
}

export const EXAM_ROUTES = [["POST", new RegExp(`${SESSION_PATH}/exam/message$`), examMessage]];

/** A repeat Done: the stored report again, no XP. */
function replay(sess) {
  const result = examResult(sess);
  const progress = {
    ...result.progress,
    xp_earned: 0,
    xp_before: result.progress.xp_after,
    level_before: result.progress.level_after,
    level_up: false,
  };
  return { ...examReport(result), already_graded: true, progress, ...progress, transcript: result.transcript };
}

function recordAttempt(sess, result) {
  const st = student(sess.persona);
  st.xp = result.xp_after;
  const problem = problemById(sess.problemId);
  const concept = conceptBySlug(problem.concept_id);
  const { overall } = result.rubric;
  // Not `st.grades`: the problem list reads that as Teach Apollo grades.
  st.attempts.unshift({
    attempt_id: sess.attemptId,
    problem_id: sess.problemId,
    concept_id: concept?.concept_id ?? null,
    concept_display_name: concept?.display_name ?? null,
    difficulty: problem.difficulty,
    score: overall.score ?? null,
    letter: overall.letter || null,
    band: overall.band ?? null,
    created_at: new Date().toISOString(),
  });
}

export async function examDone(ctx, sess) {
  const ectx = { sessionId: sess.id, attemptId: sess.attemptId };
  if (sess.exam.state === "graded") return sendJson(ctx.res, 200, replay(sess));
  if (sess.status === "ended") return sendErr(ctx.res, apolloError("session_closed", ectx));
  if (sess.exam.state === "grading") return sendErr(ctx.res, apolloError("grading_in_progress", ectx));
  if (studentTurns(sess) === 0) {
    return sendJson(ctx.res, 409, { error_code: "empty_attempt", message: EMPTY_TEXT });
  }
  Object.assign(sess, { phase: "SOLVING", exam: { state: "grading" } });
  await sleep(scaled(config.gradeDelayMs ?? 9000));
  const profile = sess.doneProfile ?? config.done ?? "intermediate";
  if (profile === "fail" || profile.startsWith("error:")) {
    Object.assign(sess, { phase: "TEACHING", exam: { state: "writing" } });
    const code = profile === "fail" ? "coverage_grading_failed" : canonicalErrorCode(profile.slice(6));
    return sendErr(ctx.res, apolloError(code, ectx));
  }
  const result = buildExamDone(sess, {
    profile: DONE_PROFILES.includes(profile) ? profile : "intermediate",
    xpBefore: student(sess.persona).xp,
  });
  recordAttempt(sess, result);
  Object.assign(sess, { phase: "REPORT", exam: { state: "graded", result } });
  return sendJson(ctx.res, 200, result);
}
