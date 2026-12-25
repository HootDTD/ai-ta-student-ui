// What the practice view does after a failed turn. Type imports only, so node tests can load it.

import type { PracticeAction, PracticeTurnBody } from "./practiceApi";
import type { PracticeView, StageRecap } from "./stages";

export interface FailurePlan {
  /** From the error body: show it in place of the current view. */
  practice?: PracticeView;
  recap?: StageRecap;
  /** Re-read the snapshot. Whatever happens, the draft stays and nothing is resent. */
  reread: boolean;
  showError: boolean;
  /** What "Try again" sends; null means no such button. */
  retry: PracticeTurnBody | null;
}

const MOVED_ON = [
  "practice_turn_conflict",
  "practice_turn_in_progress",
  "session_closed",
  "problem_withdrawn",
  "step_script_changed",
];

/**
 * Call once with the error. If the plan says `reread`, call again with the
 * re-read view: a failed turn raises the rev and its error does not carry it,
 * so "Try again" can only be built from a fresh one. `action` is what was sent.
 */
export function failurePlan(error: unknown, fresh?: PracticeView, action?: PracticeAction): FailurePlan {
  const { errorCode, status, extra = {} } = error as {
    errorCode?: string;
    status?: number;
    extra?: { practice?: PracticeView | null; recap?: StageRecap | null };
  };
  // No code is a lost connection; a coded-less 5xx is the proxy or a crash. Either
  // way the turn's outcome is unknown.
  const turnFailed =
    !errorCode || errorCode === "tutor_unavailable" || (errorCode === "unknown" && (status ?? 0) >= 500);
  // Another tab or request opened first: the re-read brings its opening.
  const lostOpenRace =
    action === "open" && (errorCode === "practice_turn_conflict" || errorCode === "practice_turn_in_progress");
  return {
    ...(extra.practice ? { practice: extra.practice } : {}),
    ...(extra.recap ? { recap: extra.recap } : {}),
    reread: turnFailed || MOVED_ON.includes(errorCode ?? ""),
    showError: errorCode !== "practice_finished" && !lostOpenRace,
    retry: turnFailed && fresh ? tryAgain(fresh) : null,
  };
}

/** What the view itself leaves to send again. */
export function tryAgain(view: PracticeView): PracticeTurnBody | null {
  if (view.in_flight || view.finished) return null;
  if (view.pending) return { action: "retry", rev: view.rev };
  return view.opened ? null : { action: "open", rev: view.rev };
}

/** A turn is still running on the server: wait and re-read. */
export function shouldPoll(practice: PracticeView | undefined): boolean {
  return !!practice?.in_flight;
}

/**
 * What this send may clear from the composer once the server has it. A send with
 * no text (retry, open, hint, more help) replaces an earlier one with nothing: that older text is
 * not what was just received.
 */
export function draftSent(body: PracticeTurnBody, after: number): { text: string; after: number } | null {
  return body.message ? { text: body.message, after } : null;
}

/**
 * Whether the draft may be cleared: the snapshot holds it as a student message
 * newer than `after`, the last `turn_index` on screen when it was sent.
 */
export function serverHasMessage(
  messages: ReadonlyArray<{ role: string; content: string; turn_index: number }>,
  sent: string,
  after: number,
): boolean {
  return messages.some((m) => m.role === "student" && m.turn_index > after && m.content.trim() === sent.trim());
}
