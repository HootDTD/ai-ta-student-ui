import type { SpeechItem } from "@/lib/inputs/contract";
import { createConnection } from "./connection";
import { createPhraseQueue, type PhraseTimes } from "./phraseQueue";
import type { RealtimeSocket } from "./realtimeSocket";
import type { TokenFailure } from "./speechToken";
import type { VoiceProgress } from "./voiceState";

export type Completion = "complete" | "incomplete";

type TranscriberOptions = {
  courseId: () => number;
  onPhrase: (phrase: SpeechItem) => void;
  onProgress: (words: Pick<VoiceProgress, "caption" | "outstanding">) => void;
  onFailed: (reason: TokenFailure) => void;
};

const FINISH_TIMEOUT_MS = 4_000;

export const createTranscriber = ({ courseId, onPhrase, onProgress, onFailed }: TranscriberOptions) => {
  const queue = createPhraseQueue(onPhrase);
  let socket: RealtimeSocket | null = null;
  let finish: ((completion: Completion) => void) | null = null;

  const forgetSocket = () => {
    socket = null;
    queue.disconnect();
  };

  const connection = createConnection({
    courseId,
    onReady: (ready) => {
      socket = ready;
      queue.replay(ready);
    },
    onEvent: (event) => {
      switch (event.type) {
        case "input_audio_buffer.committed":
          queue.confirm(event.item_id);
          break;
        case "conversation.item.input_audio_transcription.delta":
          queue.hear(event.item_id, event.delta);
          break;
        case "conversation.item.input_audio_transcription.completed":
          queue.complete(event.item_id, event.transcript);
          break;
      }
      onProgress(queue.progress());
      if (queue.isSettled()) finish?.("complete");
    },
    onLost: () => {
      forgetSocket();
      if (!queue.isSettled()) connection.open();
    },
    onFailed: (reason) => {
      forgetSocket();
      if (finish === null) onFailed(reason);
      else finish("incomplete");
    },
  });

  const disconnect = () => {
    connection.close();
    forgetSocket();
  };

  const endPhrase = (times: PhraseTimes) => {
    queue.end(times);
    onProgress(queue.progress());
    if (socket === null) connection.open();
    else socket.commit();
  };

  return {
    disconnect,
    endPhrase,
    isReconnecting: () => socket === null && connection.isRetrying(),
    waitingChunks: queue.waitingChunks,
    push: (audio: string, endedPhrase: PhraseTimes | null) => {
      queue.append(audio);
      if (socket === null) connection.open();
      else socket.append(audio);
      if (endedPhrase !== null) endPhrase(endedPhrase);
    },
    finish: () =>
      new Promise<Completion>((resolve) => {
        const timeout = setTimeout(() => finish?.("incomplete"), FINISH_TIMEOUT_MS);
        finish = (completion) => {
          clearTimeout(timeout);
          finish = null;
          disconnect();
          queue.settle();
          onProgress(queue.progress());
          resolve(completion);
        };
        if (queue.isSettled()) finish("complete");
        else connection.open();
      }),
    discard: () => {
      queue.clear();
      disconnect();
      finish?.("incomplete");
    },
  };
};
