import test from "node:test";
import assert from "node:assert/strict";
import {
  STAGE_ERROR_CODES,
  isStageErrorCode,
  stageErrorDetail,
  stageErrorTitle,
} from "../../../lib/apollo/stageErrors.ts";

// The backend's codes (build contracts section 4, as amended): a code dropped here fails.
const BACKEND_CODES = [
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
const ALL = [...BACKEND_CODES, "stage_echo_mismatch"];
const KEPT = { student_message: { id: 456, turn_index: 3 } };
const NOTHING_SENT = { student_message: null };

test("every stage error code has its own title and detail", () => {
  assert.deepEqual([...STAGE_ERROR_CODES].sort(), [...BACKEND_CODES].sort());
  for (const code of ALL) {
    assert.equal(isStageErrorCode(code), true, code);
    assert.ok(stageErrorTitle(code), code);
    assert.ok(stageErrorDetail(code, {}), code);
  }
  assert.equal(new Set(ALL.map(stageErrorTitle)).size, ALL.length);
  assert.equal(new Set(ALL.map((c) => stageErrorDetail(c, {}))).size, ALL.length);
  assert.equal(isStageErrorCode("pool_exhausted"), false);
  assert.equal(isStageErrorCode("toString"), false);
});

test("tutor_unavailable copy fits a kept message and no message", () => {
  assert.match(stageErrorDetail("tutor_unavailable", KEPT), /message is saved/i);
  assert.match(stageErrorDetail("tutor_unavailable", NOTHING_SENT), /nothing was sent/i);
  assert.doesNotMatch(stageErrorDetail("tutor_unavailable", NOTHING_SENT), /saved/i);
});

test("copy never says band or level", () => {
  for (const code of ALL) {
    for (const extra of [KEPT, NOTHING_SENT]) {
      const copy = `${stageErrorTitle(code)} ${stageErrorDetail(code, extra)}`;
      assert.doesNotMatch(copy, /\b(band|level)s?\b|—/i, code);
    }
  }
});
