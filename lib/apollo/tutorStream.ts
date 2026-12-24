// The streamed practice turn. Frames are `event:` + one JSON `data:` line:
//
//   received {session_id}            the student's message is stored
//   working  {stage, message}        0..n, backend-owned copy
//   reply    {reply}                 once, after the reply is committed
//   complete {payload}               terminal: the JSON route's body
//   error    {status, body, message} terminal: what the JSON route would return
//
// A stream that ends without a terminal event is a dropped connection; the
// backend finishes the turn regardless.

import { apolloTurnStreamingEnabled } from "@/lib/flags";
import { readSseFrames } from "@/lib/sse";
import { ApolloApiError, apolloErrorFromBody, apolloHeaders, readErrorBody } from "./api";
import { sendPracticeTurn, type PracticeReply, type PracticeTurnBody, type PracticeTurnResponse } from "./practiceApi";

export interface PracticeStreamHandlers {
  onReceived?: () => void;
  onWorking?: (stage: string, message: string) => void;
  onReply?: (reply: PracticeReply) => void;
}

export class TutorStreamInterruptedError extends Error {
  constructor(cause?: unknown) {
    super(
      "The connection to Hoot dropped. Check the latest messages before you send again.",
      cause === undefined ? undefined : { cause },
    );
    this.name = "TutorStreamInterruptedError";
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function sendPracticeTurnStreamed(
  sessionId: number,
  body: PracticeTurnBody,
  handlers: PracticeStreamHandlers = {},
): Promise<PracticeTurnResponse> {
  const res = await fetch(`/api/apollo/sessions/${sessionId}/practice/turn/stream`, {
    method: "POST",
    headers: apolloHeaders(true),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw apolloErrorFromBody(await readErrorBody(res), res.status, res.statusText);
  if (!res.body) throw new TutorStreamInterruptedError();

  try {
    for await (const frame of readSseFrames(res.body)) {
      let payload: Record<string, unknown>;
      try {
        payload = asRecord(JSON.parse(frame.data));
      } catch {
        continue;
      }
      switch (frame.event) {
        case "received":
          handlers.onReceived?.();
          break;
        case "working":
          if (typeof payload.stage === "string" && typeof payload.message === "string") {
            handlers.onWorking?.(payload.stage, payload.message);
          }
          break;
        case "reply":
          if (payload.reply && typeof payload.reply === "object") handlers.onReply?.(payload.reply as PracticeReply);
          break;
        case "complete":
          if (payload.payload && typeof payload.payload === "object") return payload.payload as PracticeTurnResponse;
          throw new TutorStreamInterruptedError();
        case "error": {
          const status = typeof payload.status === "number" ? payload.status : 500;
          const errorBody = { ...asRecord(payload.body) };
          if (typeof errorBody.message !== "string" && typeof payload.message === "string") {
            errorBody.message = payload.message;
          }
          throw apolloErrorFromBody(errorBody, status);
        }
      }
    }
  } catch (err) {
    if (err instanceof ApolloApiError || err instanceof TutorStreamInterruptedError) throw err;
    throw new TutorStreamInterruptedError(err);
  }
  throw new TutorStreamInterruptedError();
}

/** One turn over the transport the streaming switch picks. */
export function sendTurn(
  sessionId: number,
  body: PracticeTurnBody,
  handlers: PracticeStreamHandlers = {},
): Promise<PracticeTurnResponse> {
  return apolloTurnStreamingEnabled()
    ? sendPracticeTurnStreamed(sessionId, body, handlers)
    : sendPracticeTurn(sessionId, body);
}
