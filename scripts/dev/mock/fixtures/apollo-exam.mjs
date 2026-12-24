// Exam state and its snapshot fields (stage 5).

import { problemById } from "./apollo-catalog.mjs";
import { buildDone } from "./done-reports.mjs";
import { topicsFor } from "./kg.mjs";

export function newExamState(finished = false) {
  return { state: finished ? "graded" : "writing" };
}

export function examSnapshot(sess) {
  const exam = { state: sess.exam.state };
  if (exam.state !== "graded") return { exam };
  const { rubric, diagnostic_narrative, coverage, topics, feedback } = buildDone({
    profile: "intermediate",
    topics: topicsFor(problemById(sess.problemId)),
    xpBefore: 0,
    transcript: sess.messages,
  });
  return { exam, report: { rubric, diagnostic_narrative, coverage, topics, feedback } };
}
