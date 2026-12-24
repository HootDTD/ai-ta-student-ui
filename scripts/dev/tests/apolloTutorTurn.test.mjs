import test from "node:test";
import assert from "node:assert/strict";
import { STAGE_ERROR_CODES } from "../../../lib/apollo/stageErrors.ts";
import { draftSent, failurePlan, serverHasMessage, shouldPoll, tryAgain } from "../../../lib/apollo/tutorTurn.ts";

const view = (extra = {}) => ({ rev: 7, opened: true, finished: false, pending: null, ...extra });
const PENDING = { message_id: 456, action: "answer" };
const apiError = (errorCode, extra = {}, status = 409) => Object.assign(new Error(errorCode), { errorCode, extra, status });
const networkError = () => new TypeError("Failed to fetch");
const RETRIES = ["tutor_unavailable"];
const REREADS = ["session_closed", "problem_withdrawn", "step_script_changed", "practice_turn_conflict", "practice_turn_in_progress", "tutor_unavailable"];

test("every stage error code maps to one plan and none resends by itself", () => {
  const fresh = view({ rev: 9, pending: PENDING });
  for (const code of STAGE_ERROR_CODES) {
    const first = failurePlan(apiError(code, { practice: view() }));
    assert.equal(first.reread, REREADS.includes(code), code);
    assert.equal(first.showError, code !== "practice_finished", code);
    assert.equal(first.retry, null, code);
    // Even with a fresh view in hand, only a failed turn has something to try again.
    const after = failurePlan(apiError(code), fresh).retry;
    assert.equal(after !== null, RETRIES.includes(code), code);
  }
});

test("practice_finished yields the recap and no error", () => {
  const practice = view({ finished: true });
  const recap = { xp_earned: 10 };
  const plan = failurePlan(apiError("practice_finished", { practice, recap }));
  assert.equal(plan.practice, practice);
  assert.equal(plan.recap, recap);
  assert.equal(plan.showError, false);
  assert.equal(plan.reread, false);
});

test("a conflict takes the view from the body and then re-reads", () => {
  const practice = view({ rev: 12 });
  const plan = failurePlan(apiError("practice_turn_conflict", { practice }));
  assert.equal(plan.practice, practice);
  assert.equal(plan.reread, true);
});

test("tutor_unavailable re-reads before it offers Try again, and retry uses the fresh rev", () => {
  const error = apiError("tutor_unavailable", { student_message: { id: 456 } }, 503);
  assert.deepEqual(failurePlan(error), { reread: true, showError: true, retry: null });
  assert.deepEqual(failurePlan(error, view({ rev: 9, pending: PENDING })).retry, { action: "retry", rev: 9 });
});

test("a failed open is retried as open, since nothing was stored", () => {
  const error = apiError("tutor_unavailable", { student_message: null }, 503);
  assert.deepEqual(failurePlan(error, view({ rev: 2, opened: false })).retry, { action: "open", rev: 2 });
});

test("a network error or a server crash re-reads before anything else", () => {
  for (const error of [networkError(), apiError("unknown", {}, 502)]) {
    assert.deepEqual(failurePlan(error), { reread: true, showError: true, retry: null });
    assert.deepEqual(failurePlan(error, view({ pending: PENDING })).retry, { action: "retry", rev: 7 });
  }
});

test("a network error with no pending row keeps the draft", () => {
  assert.equal(failurePlan(networkError(), view()).retry, null);
  const before = [{ role: "student", content: "4 m/s", turn_index: 1 }];
  // An identical earlier answer does not count as this send having arrived.
  assert.equal(serverHasMessage(before, "4 m/s", 2), false);
});

test("the draft is cleared only when the server has that message", () => {
  const messages = [{ role: "student", content: "4 m/s", turn_index: 3 }];
  assert.equal(serverHasMessage(messages, "  4 m/s\n", 2), true);
  assert.equal(serverHasMessage(messages, "5 m/s", 2), false);
  assert.equal(serverHasMessage([{ role: "apollo", content: "4 m/s", turn_index: 3 }], "4 m/s", 2), false);
});

test("a turn in flight polls and does not offer Try again", () => {
  const inFlight = view({ pending: PENDING, in_flight: true });
  assert.equal(shouldPoll(inFlight), true);
  assert.equal(failurePlan(networkError(), inFlight).retry, null);
  assert.equal(shouldPoll(view({ pending: PENDING })), false);
  assert.equal(shouldPoll(undefined), false);
});

test("any other refusal shows the error and keeps what the body says", () => {
  const practice = view({ rev: 8 });
  assert.deepEqual(failurePlan(apiError("action_not_allowed", { practice })), {
    reread: false,
    showError: true,
    retry: null,
    practice,
  });
  assert.equal(failurePlan(apiError("unknown", {}, 422)).reread, false);
});

test("a lost open race shows no error; the same refusal on any other turn does", () => {
  for (const code of ["practice_turn_conflict", "practice_turn_in_progress"]) {
    const lost = failurePlan(apiError(code), undefined, "open");
    assert.equal(lost.showError, false, code);
    assert.equal(lost.reread, true, code);
    assert.equal(failurePlan(apiError(code), undefined, "answer").showError, true, code);
  }
  assert.equal(failurePlan(apiError("tutor_unavailable"), undefined, "open").showError, true);
});

test("a re-read view alone offers Try again only for an unanswered message or a missing opening", () => {
  assert.deepEqual(tryAgain(view({ pending: PENDING })), { action: "retry", rev: 7 });
  assert.deepEqual(tryAgain(view({ opened: false })), { action: "open", rev: 7 });
  assert.equal(tryAgain(view()), null);
  assert.equal(tryAgain(view({ pending: PENDING, in_flight: true })), null);
  assert.equal(tryAgain(view({ pending: PENDING, finished: true })), null);
});

test("only a send that carries a message may clear the draft, never an earlier one", () => {
  assert.deepEqual(draftSent({ action: "answer", message: "4 m/s", rev: 7 }, 2), { text: "4 m/s", after: 2 });
  // "Try again" sends no text: what is in the box never reached the server.
  assert.equal(draftSent({ action: "retry", rev: 7 }, 2), null);
  assert.equal(draftSent({ action: "open", rev: 7 }, -1), null);
});
