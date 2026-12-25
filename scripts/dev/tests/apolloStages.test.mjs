import test from "node:test";
import assert from "node:assert/strict";
import {
  endedSentence,
  initialStage,
  nextLevel,
  sessionStage,
  showsEndedView,
  stageMark,
  visibleProblems,
} from "../../../lib/apollo/stages.ts";

const grade = { score: 90, letter: "A", band: "advanced" };

const picker = (over = {}) => ({
  available: [1, 2, 3, 4, 5],
  recommended: { stage: 2, reason_code: "clean_run", reason: "", harder: false },
  finished: [],
  offered: {},
  done: {},
  started: {},
  grades: {},
  ...over,
});

test("a grade shows only for stages 4 and 5", () => {
  const grades = Object.fromEntries([1, 2, 3, 4, 5].map((s) => [s, { p01: grade }]));
  for (const stage of [1, 2, 3]) assert.equal(stageMark(picker({ grades }), stage, "p01"), null);
  for (const stage of [4, 5]) assert.deepEqual(stageMark(picker({ grades }), stage, "p01"), { kind: "grade", grade });
});

test("finished wins over tried, and a grade wins over finished", () => {
  const marks = picker({ done: { p01: [2, 4] }, started: { p01: [2, 4], p02: [2] }, grades: { 4: { p01: grade } } });
  assert.deepEqual(stageMark(marks, 2, "p01"), { kind: "finished" });
  assert.deepEqual(stageMark(marks, 4, "p01"), { kind: "grade", grade });
  assert.deepEqual(stageMark(marks, 2, "p02"), { kind: "tried" });
  assert.equal(stageMark(marks, 3, "p01"), null);
});

test("only offered problems are visible, in backend order", () => {
  const problems = [{ id: "p03" }, { id: "p01" }, { id: "p02" }];
  const offered = { 1: ["p02", "p03"] };
  assert.deepEqual(visibleProblems(problems, picker({ offered }), 1), [{ id: "p03" }, { id: "p02" }]);
  assert.deepEqual(visibleProblems(problems, picker({ offered }), 5), []);
});

test("a missing stage reads as Teach Apollo", () => {
  assert.equal(sessionStage({}), 4);
  assert.equal(sessionStage({ stage: 1 }), 1);
});

test("the preselected stage is the recommended one", () => {
  assert.equal(initialStage(picker()), 2);
});

test("preselection applies once per concept and never replaces a manual choice", () => {
  const next = picker({ recommended: { stage: 4, reason_code: "apollo_intermediate", reason: "", harder: false } });
  assert.equal(initialStage(picker()), 2);
  // A later payload for the same concept (difficulty change, reload) keeps what is selected.
  assert.equal(initialStage(next, 2), 2);
  assert.equal(initialStage(next, 5), 5);
  // A stage the course no longer serves cannot stay selected.
  assert.equal(initialStage(picker({ available: [2, 4] }), 5), 2);
});

test("a stage with an empty entry stays selectable", () => {
  const empty = { 5: { reason_code: "all_practiced", reason: "", topup_queued: false, other_difficulties: [] } };
  assert.equal(initialStage(picker({ empty, offered: { 5: [] } }), 5), 5);
});

test("closed copy uses the backend reason and falls back to today's sentence", () => {
  const reason = "This problem was withdrawn.";
  assert.equal(endedSentence({ closed: { reason_code: "problem_withdrawn", reason } }), reason);
  assert.equal(endedSentence({}), "You've ended this Apollo session.");
});

test("an ended session with a recap or report shows the stage view", () => {
  assert.equal(showsEndedView({ status: "ended" }), true);
  assert.equal(showsEndedView({ status: "ended", recap: {} }), false);
  assert.equal(showsEndedView({ status: "ended", report: {} }), false);
  assert.equal(showsEndedView({ status: "active" }), false);
});

const next = (over, stage = 1) => nextLevel(picker(over), stage);

test("the next level is one up, on a problem not yet worked at any level", () => {
  const offered = { 2: ["a", "b", "c"] };
  assert.deepEqual(next({ offered, done: { a: [1] }, started: { b: [3] } }), { stage: 2, problemId: "c" });
  assert.deepEqual(next({ offered: { 4: ["z"] } }, 3), { stage: 4, problemId: "z" });
});

test("with every problem worked, one not finished at the next level is taken", () => {
  const offered = { 2: ["a", "b"] };
  assert.deepEqual(next({ offered, done: { a: [1, 2], b: [1] } }), { stage: 2, problemId: "b" });
});

test("no next level when it is not served, offers nothing, or would only repeat", () => {
  assert.equal(next({ available: [1, 3], offered: { 2: ["a"] } }), null);
  assert.equal(next({ offered: { 2: [] } }), null);
  assert.equal(next({ offered: {} }), null);
  assert.equal(next({ offered: { 2: ["a"] }, done: { a: [2] } }), null);
});
