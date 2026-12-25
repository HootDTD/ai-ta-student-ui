// Student copy for the stage error codes. Pure, so node tests can load it.

export const STAGE_ERROR_CODES = [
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
] as const;

export type StageErrorCode =
  | (typeof STAGE_ERROR_CODES)[number]
  // Raised by this client only: the server started another stage than the one asked for.
  | "stage_echo_mismatch";

type Extra = Record<string, unknown>;

const COPY: Record<StageErrorCode, { title: string; detail: string | ((extra: Extra) => string) }> = {
  stages_not_enabled: {
    title: "Stages are off for this course",
    detail: "Only Teach Apollo is open here. Go back to the problems and start again.",
  },
  stage_not_available: {
    title: "That stage isn't available yet",
    detail: "Pick another stage for this problem.",
  },
  wrong_stage_route: {
    title: "That doesn't work in this stage",
    detail: "This session is running a different stage. Reload the page to continue it.",
  },
  problem_already_practiced: {
    title: "You've already practiced this problem",
    detail: "Hoot walked you through it, so it can't be graded. Pick a different problem.",
  },
  problem_required: {
    title: "No problem picked",
    detail: "Pick a problem to start.",
  },
  step_script_unavailable: {
    title: "No practice for this problem yet",
    detail: "Hoot doesn't have the steps for it. Pick another problem or another stage.",
  },
  step_script_changed: {
    title: "This problem was updated",
    detail: "Its steps changed while you were working. Start the problem again.",
  },
  practice_turn_in_progress: {
    title: "Still working on your last message",
    detail: "Wait a moment, then check for Hoot's reply.",
  },
  practice_turn_conflict: {
    title: "This session moved on",
    detail: "It may be open in another tab. Check the latest messages before you send again.",
  },
  practice_finished: {
    title: "This problem is finished",
    detail: "There's nothing more to send here. Your recap has the next step.",
  },
  action_not_allowed: {
    title: "That isn't available right now",
    detail: "Carry on with the step in front of you.",
  },
  turn_limit_reached: {
    title: "This attempt has run long",
    detail: "It can't take more messages. Start the problem again.",
  },
  tutor_unavailable: {
    title: "Hoot couldn't reply",
    detail: (extra) =>
      extra.student_message
        ? "Your message is saved, so you don't need to type it again. Try again in a moment."
        : "Nothing was sent. Try again in a moment.",
  },
  empty_message: {
    title: "Nothing to send",
    detail: "Write something first.",
  },
  message_too_long: {
    title: "That's too long to send",
    detail:
      "A message can be up to 8,000 characters, and a whole Exam answer up to 24,000. Shorten it and send it again.",
  },
  session_closed: {
    title: "This session is closed",
    detail: "Go back to the problems to start another one.",
  },
  problem_withdrawn: {
    title: "This problem was withdrawn",
    detail: "It's no longer in use. Pick a different problem.",
  },
  stage_echo_mismatch: {
    title: "Couldn't start that stage",
    detail: "A different stage from the one you picked was started. Go back to the problems and try again.",
  },
};

export function isStageErrorCode(code: string): code is StageErrorCode {
  return Object.prototype.hasOwnProperty.call(COPY, code);
}

export function stageErrorTitle(code: StageErrorCode): string {
  return COPY[code].title;
}

export function stageErrorDetail(code: StageErrorCode, extra: Extra): string {
  const { detail } = COPY[code];
  return typeof detail === "function" ? detail(extra) : detail;
}

/**
 * The sentence for a failure whose own message is not fit for a student: a fetch that never connected
 * (a TypeError) or a server error with no code. Null for everything else, which keeps its message.
 * `unsent` is true when the failed send's text is still in the box.
 */
export function transportDetail(error: unknown, unsent: boolean): string | null {
  if (error instanceof TypeError) {
    return unsent
      ? "Your message wasn't sent, and it's still in the box. Check your connection and send it again."
      : "Couldn't reach Hoot. Check your connection and try again.";
  }
  const { errorCode, status } = error as { errorCode?: string; status?: number };
  if (errorCode !== "unknown" || !status || status < 500) return null;
  return unsent
    ? "Hoot didn't get that. Your message is still in the box, so send it again."
    : "Something went wrong on our side. Try again in a moment.";
}
