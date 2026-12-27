import type { RealtimeEvent } from "./realtimeEvents";
import { openRealtimeSocket, type RealtimeSocket } from "./realtimeSocket";
import { requestSpeechToken, type TokenFailure } from "./speechToken";

type TranscriptEvent = Exclude<RealtimeEvent, { type: "session.created" | `${string}failed` | "error" | "malformed" }>;

type ConnectionOptions = {
  courseId: () => number;
  onReady: (socket: RealtimeSocket) => void;
  onEvent: (event: TranscriptEvent) => void;
  onLost: () => void;
  onFailed: (reason: TokenFailure) => void;
};

const ATTEMPT_DELAYS_MS = [0, 1_000, 2_000, 4_000, 8_000];
const CONNECT_TIMEOUT_MS = 10_000;

export const createConnection = ({ courseId, onReady, onEvent, onLost, onFailed }: ConnectionOptions) => {
  let attempt: AbortController | null = null;
  let failures = 0;

  const abandon = () => {
    attempt?.abort();
    attempt = null;
  };

  const close = () => {
    abandon();
    failures = 0;
  };

  const fail = (reason: TokenFailure) => {
    close();
    onFailed(reason);
  };

  const lose = () => {
    abandon();
    failures += 1;
    if (failures === ATTEMPT_DELAYS_MS.length) fail("connection_lost");
    else onLost();
  };

  const establish = async (signal: AbortSignal) => {
    const timeout = setTimeout(lose, CONNECT_TIMEOUT_MS);
    signal.addEventListener("abort", () => clearTimeout(timeout));
    const result = await requestSpeechToken(courseId(), signal);
    if (signal.aborted) return;
    if (!result.ok) return result.reason === "connection_lost" ? lose() : fail(result.reason);

    const receive = (event: RealtimeEvent) => {
      switch (event.type) {
        case "session.created":
          clearTimeout(timeout);
          return onReady(socket);
        case "conversation.item.input_audio_transcription.completed":
          failures = 0;
          return onEvent(event);
        case "conversation.item.input_audio_transcription.delta":
        case "input_audio_buffer.committed":
          return onEvent(event);
        case "conversation.item.input_audio_transcription.failed":
        case "error":
        case "malformed":
          return lose();
      }
    };
    const socket = openRealtimeSocket(result.token, { onEvent: receive, onClosed: lose }, signal);
  };

  return {
    close,
    isRetrying: () => failures > 0,
    open: () => {
      if (attempt !== null) return;
      const { signal } = (attempt = new AbortController());
      const start = setTimeout(() => void establish(signal), ATTEMPT_DELAYS_MS.at(failures));
      signal.addEventListener("abort", () => clearTimeout(start));
    },
  };
};
