// The practice stages' turn (stages 1 to 3): wire types and the JSON route. The
// streamed route and the choice between the two are in ./tutorStream.

import type { CitationMeta } from "@/components/CitationChip";
import { apolloErrorFromBody, apolloHeaders, readErrorBody } from "./api";
import type { PracticeView, StageRecap } from "./stages";

export type PracticeAction = "open" | "answer" | "hint" | "more_help" | "retry";

export interface PracticeTurnBody {
  action: PracticeAction;
  /** Only for `answer`. */
  message?: string;
  /** The `practice.rev` last seen. */
  rev: number;
}

export interface PracticeReply {
  id: number;
  content: string;
  citations: CitationMeta[];
}

export interface PracticeTurnResponse {
  reply: PracticeReply;
  practice: PracticeView;
  /** Only on a finished attempt. */
  recap?: StageRecap;
}

export async function sendPracticeTurn(
  sessionId: number,
  body: PracticeTurnBody,
): Promise<PracticeTurnResponse> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/practice/turn`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw apolloErrorFromBody(await readErrorBody(res), res.status, res.statusText);
  return res.json();
}
