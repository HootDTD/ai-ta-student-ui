// Exam state and its snapshot fields (stage 5).

import { problemById } from "./apollo-catalog.mjs";
import { buildDone } from "./done-reports.mjs";
import { topicsFor } from "./kg.mjs";

export function newExamState(finished = false) {
  return { state: finished ? "graded" : "writing" };
}

/** A Done result as an Exam serves it: every idea counts, so none is left "unprobed". */
export function buildExamDone(sess, { profile, xpBefore }) {
  const topics = topicsFor(problemById(sess.problemId));
  const result = buildDone({
    profile,
    topics,
    xpBefore,
    transcript: sess.messages.map(({ role, content }) => ({ role, content })),
  });
  const reference = new Map(topics.map((t) => [t.canonical_key, t.reference_text]));
  result.topics = result.topics?.map((c) =>
    c.status === "unprobed" ? { ...c, status: "missing", reference_text: reference.get(c.canonical_key) } : c,
  );
  for (const [key, status] of Object.entries(result.coverage.per_step)) {
    if (status === "unprobed") result.coverage.per_step[key] = "missing";
  }
  return result;
}

export function examReport({ rubric, diagnostic_narrative, coverage, topics, feedback, number_note }) {
  return { rubric, diagnostic_narrative, coverage, topics, feedback, number_note };
}

/** The graded result; a session that started finished has none stored, so one is built. */
export function examResult(sess) {
  return sess.exam.result ?? buildExamDone(sess, { profile: "intermediate", xpBefore: 0 });
}

export function examSnapshot(sess) {
  const exam = { state: sess.exam.state };
  if (exam.state !== "graded") return { exam };
  return { exam, report: examReport(examResult(sess)) };
}
