import type { AskErrorCode } from "@/lib/inputs/contract";

export type WorkFailure = AskErrorCode | "not_sent" | "too_many_shapes";

export type FailureNotice = { text: string; canResend: boolean };

const TURN = {
  notSent: "Message not sent.",
  unanswered: "Hoot couldn't answer this question.",
  kept: "Your sketch and explanation are still here.",
};
const CORRECTION = {
  notSent: "Correction not sent.",
  unanswered: "Hoot couldn't answer this correction.",
  kept: "Your edited lines are still here.",
};

/** What a student is told about a work turn Hoot did not begin to answer. Never the server's own text. */
export const failureNotice = (failure: WorkFailure, isCorrection: boolean): FailureNotice => {
  const { notSent, unanswered, kept } = isCorrection ? CORRECTION : TURN;
  switch (failure) {
    case "not_sent":
      return { text: `${notSent} ${kept}`, canResend: true };
    case "too_many_shapes":
      return { text: "This sketch has too many shapes to send. Remove it and start a new one.", canResend: false };
    case "invalid_attachment":
      return { text: "Hoot couldn't read an attached image. Remove it, or attach it again.", canResend: true };
    case "sketch_unreadable":
      return { text: `Hoot couldn't read this sketch. ${kept}`, canResend: true };
    case "pipeline_failed":
      return { text: `${unanswered} ${kept}`, canResend: true };
  }
};
