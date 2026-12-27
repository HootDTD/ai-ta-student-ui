import { clockTime, type TurnClock } from "@/lib/inputs/timeline";
import { openCapture, type Capture, type CaptureFailure, type Interruption } from "./capture";
import { toBase64Pcm16 } from "./pcm";
import { createPhraseDetector } from "./phraseDetector";
import type { PhraseTimes } from "./phraseQueue";
import { createSignalState } from "./signalState";

export type Signal = ReturnType<ReturnType<typeof createSignalState>["push"]>;
export type RecordedChunk = { audio: string; level: number; signal: Signal; speaking: boolean; phrase: PhraseTimes | null };
export type Recording = ReturnType<typeof openRecording>;

type RecordingListeners = {
  onGranted: () => void;
  onChunk: (chunk: RecordedChunk) => void;
  onInterrupted: (interruption: Interruption) => void;
};

export const openRecording = (clock: TurnClock, { onGranted, onChunk, onInterrupted }: RecordingListeners) => {
  const microphone = new AbortController();
  const detector = createPhraseDetector();
  const signalState = createSignalState();
  let capture: Capture | null = null;

  const toTimes = (range: ReturnType<typeof detector.finish>): PhraseTimes | null => {
    if (range === null || capture === null) return null;
    return {
      t0: clockTime(clock, capture.pageTime(range.startFrame)),
      t1: clockTime(clock, capture.pageTime(range.endFrame)),
    };
  };

  const open = async (): Promise<"opened" | "stopped" | CaptureFailure> => {
    const result = await openCapture(
      {
        onGranted,
        onChunk: (chunk) => {
          const { speech, phrase } = detector.push(chunk);
          onChunk({
            audio: toBase64Pcm16(chunk.samples),
            level: chunk.rms,
            signal: signalState.push(chunk, speech),
            speaking: detector.isSpeaking(),
            phrase: toTimes(phrase),
          });
        },
        onInterrupted,
      },
      microphone.signal,
    );
    if (!result.ok) return result.reason;
    capture = result.capture;
    return "opened";
  };

  return {
    opened: open(),
    pause: () => {
      capture?.setPaused(true);
      return toTimes(detector.finish());
    },
    resume: () => capture?.setPaused(false),
    stop: () => {
      microphone.abort();
      return toTimes(detector.finish());
    },
  };
};
