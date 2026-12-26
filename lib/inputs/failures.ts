import type { AskErrorCode } from "@/lib/inputs/contract";

export type WorkFailure = AskErrorCode | "not_sent" | "too_many_shapes";

export type FailureNotice = { text: string; canResend: boolean };

/** What the failed request carried: a sketch (with or without speech), speech alone, or a corrected reading. */
export type WorkKind = "sketch" | "speech" | "correction";

const TEXTS: Record<WorkKind, { notSent: string; unanswered: string; unreadable: string; kept: string }> = {
  sketch: {
    notSent: "Message not sent.",
    unanswered: "Hoot couldn't answer this question.",
    unreadable: "Hoot couldn't read this sketch.",
    kept: "Your sketch and explanation are still here.",
  },
  speech: {
    notSent: "Message not sent.",
    unanswered: "Hoot couldn't answer this question.",
    unreadable: "Hoot couldn't follow this explanation.",
    kept: "Your words are still here.",
  },
  correction: {
    notSent: "Correction not sent.",
    unanswered: "Hoot couldn't answer this correction.",
    unreadable: "Hoot couldn't read this sketch.",
    kept: "Your edited lines are still here.",
  },
};

/** What a student is told about a work turn Hoot did not begin to answer. Never the server's own text. */
export const failureNotice = (failure: WorkFailure, kind: WorkKind): FailureNotice => {
  const { notSent, unanswered, unreadable, kept } = TEXTS[kind];
  switch (failure) {
    case "not_sent":
      return { text: `${notSent} ${kept}`, canResend: true };
    case "too_many_shapes":
      return { text: "This sketch has too many shapes to send. Remove it and start a new one.", canResend: false };
    case "invalid_attachment":
      return { text: "Hoot couldn't read an attached image. Remove it, or attach it again.", canResend: true };
    case "sketch_unreadable":
      return { text: `${unreadable} ${kept}`, canResend: true };
    case "pipeline_failed":
      return { text: `${unanswered} ${kept}`, canResend: true };
  }
};
