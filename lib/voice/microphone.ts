import type { TurnClock } from "@/lib/inputs/timeline";
import type { CaptureFailure } from "./capture";
import type { PhraseTimes } from "./phraseQueue";
import { openRecording, type RecordedChunk, type Recording } from "./recording";
import type { PauseReason } from "./voiceState";

type MicrophoneListeners = {
  onGranted: () => void;
  onChunk: (chunk: RecordedChunk) => void;
  onPhrase: (times: PhraseTimes) => void;
  onPaused: (reason: PauseReason) => void;
  onHoldEnded: () => void;
};

const PAUSE_HOLD_MS = 60_000;

export const createMicrophone = (
  openClock: () => TurnClock,
  { onGranted, onChunk, onPhrase, onPaused, onHoldEnded }: MicrophoneListeners,
) => {
  let recording: Recording | null = null;
  let hold: ReturnType<typeof setTimeout> | undefined;

  const endPhrase = (times: PhraseTimes | null) => {
    if (times !== null) onPhrase(times);
  };

  const release = () => {
    clearTimeout(hold);
    const released = recording;
    recording = null;
    if (released !== null) endPhrase(released.stop());
  };

  const pause = (reason: PauseReason) => {
    if (recording === null) return;
    if (reason === "student") endPhrase(recording.pause());
    else release();
    clearTimeout(hold);
    hold = setTimeout(() => {
      release();
      onHoldEnded();
    }, PAUSE_HOLD_MS);
    onPaused(reason);
  };

  return {
    isOpen: () => recording !== null,
    release,
    pause,
    resume: () => {
      clearTimeout(hold);
      recording?.resume();
    },
    open: async (): Promise<"opened" | "stopped" | CaptureFailure> => {
      clearTimeout(hold);
      const opening = openRecording(openClock(), { onGranted, onChunk, onInterrupted: pause });
      recording = opening;
      const outcome = await opening.opened;
      if (recording !== opening) return "stopped";
      if (outcome !== "opened") release();
      return outcome;
    },
  };
};
