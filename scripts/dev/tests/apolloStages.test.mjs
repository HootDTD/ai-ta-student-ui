import test from "node:test";
import assert from "node:assert/strict";
import {
  endedSentence,
  nextLevel,
  sessionStage,
  showsEndedView,
} from "../../../lib/apollo/stages.ts";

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

test("a missing stage reads as Teach Apollo", () => {
  assert.equal(sessionStage({}), 4);
  assert.equal(sessionStage({ stage: 1 }), 1);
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
